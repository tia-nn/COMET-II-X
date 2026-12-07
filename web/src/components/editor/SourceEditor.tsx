import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { addressGutter, buildMarks, setBuildMarks, sourceExtensions } from "#/components/editor/sourceExtensions";
import type { Casl2xResult } from "#/core/index";
import { reconcileStates } from "#/editor/editorStates";
import { columnToOffset, offsetToColumn } from "#/editor/sourceMarks";

// ソースの編集の部分（docs/design/basic/frontend.md 3.5 節、detail/frontend.md 4.2 節）。CodeMirror 6 を包む。
// - CodeMirror の EditorView は、最初の描画のあとに 1 つ作り、アンマウントで壊す。
// - 書き換えるたびに onChange に、選んでいるファイルのパスと中身を渡す。ソースの持ち主は EditorController のまま。
// - ファイルのパスごとに EditorState を Map に持ち、選び直したら EditorView.setState で入れ替える（元に戻すの履歴とカーソルの位置を残す）。
//   初めて選んだファイルは、その中身で EditorState を作る。
// - 選んでいるファイルの中身が持っている EditorState の中身と違ったら（「新規」「開く」）、作り直す（履歴を消し、カーソルを先頭に置く）。
// - プロジェクトからなくなったファイルの EditorState は捨てる。名前を変えたファイルは新しいパスへ移す（editor/editorStates.ts）。
// - アセンブルの結果の印は、書き換えた後アセンブルし直すまで（buildStale）は前の結果のものを写して出しておき、
//   新しい結果が来たら作り直す。
// - 「ファイルと行と桁へ移る」関数を ref で出す（問題の一覧とラベルの表から使う）。ほかのファイルなら onSelect で選び直し、
//   そのファイルの EditorState に入れ替えたときに移る。

/** カーソルの位置と行の数。桁はアセンブラと同じく符号位置で 1 から数え、タブも 1 桁。 */
export type SourceCursor = { line: number; column: number; lines: number };

/** ref で出す操作。 */
export type SourceEditorHandle = {
  /**
   * そのファイルを選び、その行と桁（符号位置で 1 から。0 なら行の頭）にカーソルを置き、見える所までスクロールして、フォーカスを移す。
   * プロジェクトにないファイルなら何もしない。
   */
  goTo(path: string, line: number, column: number): void;
};

export type SourceEditorProps = {
  /** 選んでいるファイルのパス。 */
  path: string;
  /** プロジェクトのファイルのパス。なくなったファイルの EditorState を捨てるのに使う。 */
  files: readonly string[];
  /** プロジェクトのファイルの中身。 */
  sourceOf: (path: string) => string;
  /**
   * 最後にアセンブルした結果。errors には、リンクの結果のものとリンクしないファイルのものを入れておく。
   * 選んでいるファイルのもの（file がパスと同じもの）だけを出す。
   */
  build: Casl2xResult;
  /** 書き換えた後、まだアセンブルし直していないとき true。 */
  buildStale: boolean;
  /** 番地の列を出すか。リンクの結果にエラーがあるとき（lines が空）と、リンクしないファイルでは、これによらず出さない。 */
  showAddress: boolean;
  /** 選んでいるファイルがリンクの順に入っているか。 */
  linked: boolean;
  /** タブの幅。見え方だけを変え、ソースの中身は変えない。 */
  tabSize: number;
  /** エディタの画面が表示されているか。hidden から戻ったときに計測し直し、スクロール位置を戻す。 */
  active?: boolean;
  onChange: (path: string, source: string) => void;
  onCursorChange: (cursor: SourceCursor) => void;
  /** ほかのファイルへ移るときに、そのファイルを選ぶ。 */
  onSelect: (path: string) => void;
  ref?: Ref<SourceEditorHandle>;
};

function cursorOf(state: EditorState): SourceCursor {
  const head = state.selection.main.head;
  const line = state.doc.lineAt(head);
  return { line: line.number, column: offsetToColumn(line.text, head - line.from), lines: state.doc.lines };
}

export function SourceEditor({
  path,
  files,
  sourceOf,
  build,
  buildStale,
  showAddress,
  linked,
  tabSize,
  active = true,
  onChange,
  onCursorChange,
  onSelect,
  ref,
}: SourceEditorProps) {
  const parent = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [tabSizeCompartment] = useState(() => new Compartment());
  const [addressCompartment] = useState(() => new Compartment());
  // CodeMirror の中から呼ぶものは、最新の props を ref で読む
  const latest = useRef({ path, files, sourceOf, showAddress, linked, tabSize, active, onChange, onCursorChange, onSelect });
  latest.current = { path, files, sourceOf, showAddress, linked, tabSize, active, onChange, onCursorChange, onSelect };
  // 今出している印の元の結果（アセンブルし直すまでは前の結果）
  const shownBuild = useRef(build);
  // パスごとの EditorState。今出しているファイルのものは、入れ替えるときに view.state から書き戻す
  const states = useRef(new Map<string, EditorState>());
  // 今 view に出しているファイルのパス
  const shownPath = useRef<string | undefined>(undefined);
  // ほかのファイルへ移るときの、入れ替えた後に移る位置
  const pendingGoTo = useRef<{ path: string; line: number; column: number } | null>(null);
  const savedScrollTop = useRef(0);

  const addressExtension = () => (latest.current.showAddress && latest.current.linked && shownBuild.current.lines.length > 0 ? addressGutter : []);

  /** 中身が doc の新しい状態。履歴は空で、カーソルは先頭。 */
  const createState = (doc: string) =>
    EditorState.create({
      doc,
      extensions: [
        sourceExtensions(),
        tabSizeCompartment.of(EditorState.tabSize.of(latest.current.tabSize)),
        addressCompartment.of(addressExtension()),
        EditorView.updateListener.of((update) => {
          // 書き換えられるのは今出しているファイルだけ
          if (update.docChanged) latest.current.onChange(latest.current.path, update.state.doc.toString());
          if (update.docChanged || update.selectionSet) latest.current.onCursorChange(cursorOf(update.state));
        }),
        EditorView.domEventHandlers({
          scroll(_event, view) {
            if (latest.current.active) savedScrollTop.current = view.scrollDOM.scrollTop;
          },
        }),
      ],
    });

  /** 今の中身に合わせて、shownBuild の印と、番地の列とタブの幅を作り直す。 */
  const applyBuild = (view: EditorView) => {
    view.dispatch({
      effects: [
        setBuildMarks.of(buildMarks(view.state.doc, shownBuild.current, latest.current.path)),
        addressCompartment.reconfigure(addressExtension()),
        tabSizeCompartment.reconfigure(EditorState.tabSize.of(latest.current.tabSize)),
      ],
    });
  };

  /** その行と桁にカーソルを置き、スクロールしてフォーカスを移す。 */
  const moveTo = (view: EditorView, line: number, column: number) => {
    const target = view.state.doc.line(Math.min(Math.max(line, 1), view.state.doc.lines));
    const pos = target.from + columnToOffset(target.text, Math.max(column, 1));
    view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "center" }) });
    view.focus();
  };

  /**
   * 持っている EditorState をプロジェクトに合わせ、選んでいるファイルのものを view に出す。
   * 最初の描画のあとと、選んでいるファイル、ファイルの一覧、選んでいるファイルの中身が変わったときに呼ぶ。
   */
  const sync = (view: EditorView) => {
    const { path, files, sourceOf } = latest.current;
    const map = states.current;
    // 今出しているファイルの状態を書き戻す
    if (shownPath.current !== undefined) map.set(shownPath.current, view.state);

    const { moves, removed } = reconcileStates(map.keys(), files, (p) => map.get(p)?.doc.toString() ?? "", sourceOf);
    for (const [from, to] of moves) {
      const state = map.get(from);
      map.delete(from);
      if (state !== undefined) map.set(to, state);
      if (shownPath.current === from) shownPath.current = to;
    }
    for (const p of removed) map.delete(p);

    const source = sourceOf(path);
    let state = map.get(path);
    if (state === undefined || state.doc.toString() !== source) {
      state = createState(source);
      map.set(path, state);
    }
    if (view.state !== state) {
      view.setState(state);
      shownPath.current = path;
      savedScrollTop.current = 0;
      applyBuild(view);
      latest.current.onCursorChange(cursorOf(view.state));
    } else if (shownPath.current !== path) {
      // 名前を変えて、同じ状態が新しいパスに移ったとき: 印をそのパスのもので作り直す
      shownPath.current = path;
      applyBuild(view);
    }

    const pending = pendingGoTo.current;
    if (pending !== null && pending.path === path) {
      pendingGoTo.current = null;
      moveTo(view, pending.line, pending.column);
    }
  };

  // 最初の描画のあとに 1 つ作り、アンマウントで壊す
  // biome-ignore lint/correctness/useExhaustiveDependencies: sync は latest の ref 経由で読むため、作り直しは初回の 1 回だけにする
  useEffect(() => {
    if (parent.current === null) return;
    const view = new EditorView({ state: EditorState.create(), parent: parent.current });
    viewRef.current = view;
    sync(view);
    return () => {
      view.destroy();
      viewRef.current = null;
      states.current.clear();
      shownPath.current = undefined;
    };
    // 作るのは 1 回だけ。props の変わりは下の effect で入れる
  }, []);

  // 選び直したとき、ファイルが増えたり減ったりしたとき、外から中身が変わったとき（「新規」「開く」）
  const source = sourceOf(path);
  // biome-ignore lint/correctness/useExhaustiveDependencies: sync は latest の ref 経由で読むが、対象が変わったときだけ走らせる
  useEffect(() => {
    const view = viewRef.current;
    if (view === null) return;
    sync(view);
  }, [path, files, source]);

  // アセンブルし直したら、印を作り直す。待っている間は、前の結果の印を写したまま
  // biome-ignore lint/correctness/useExhaustiveDependencies: applyBuild は最新の ref を読むため、build と buildStale だけを監視する
  useEffect(() => {
    const view = viewRef.current;
    if (view === null || buildStale || shownBuild.current === build) return;
    shownBuild.current = build;
    applyBuild(view);
  }, [build, buildStale]);

  // 「番地を出す」の付け外し。リンクの順に入れたり外したりしたときも
  // biome-ignore lint/correctness/useExhaustiveDependencies: addressExtension は latest の ref を読み、compartment は安定しているため
  useEffect(() => {
    viewRef.current?.dispatch({ effects: addressCompartment.reconfigure(addressExtension()) });
  }, [showAddress, linked]);

  // タブの幅
  useEffect(() => {
    viewRef.current?.dispatch({ effects: tabSizeCompartment.reconfigure(EditorState.tabSize.of(tabSize)) });
  }, [tabSize, tabSizeCompartment]);

  // hidden（display: none）から戻ったときに、計測し直してスクロール位置を戻す
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!active || view === null) return;
    view.requestMeasure();
    view.scrollDOM.scrollTop = savedScrollTop.current;
  }, [active]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: moveTo は DOM と引数だけを使い、ref の安定な関数として 1 回だけ作る
  useImperativeHandle(
    ref,
    () => ({
      goTo(target, line, column) {
        const view = viewRef.current;
        if (view === null || !latest.current.files.includes(target)) return;
        if (target === shownPath.current) {
          pendingGoTo.current = null;
          moveTo(view, line, column);
        } else {
          pendingGoTo.current = { path: target, line, column };
          latest.current.onSelect(target);
        }
      },
    }),
    [],
  );

  // 高さは置いた場所に合わせ、中でスクロールする
  return <div ref={parent} className="h-full min-h-0" />;
}
