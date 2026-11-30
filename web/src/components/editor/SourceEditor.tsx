import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Casl2xResult } from "../../core";
import { columnToOffset, offsetToColumn } from "../../editor/sourceMarks";
import { addressGutter, buildMarks, setBuildMarks, sourceExtensions } from "./sourceExtensions";

// ソースの編集の部分（docs/design/frontend.md 5.5 節）。CodeMirror 6 を包む。
// - CodeMirror の EditorView は、最初の描画のあとに 1 つ作り、アンマウントで壊す。
// - 書き換えるたびに onChange に渡す。ソースの持ち主は EditorController のまま（5.3 節）。
// - 渡された source が CodeMirror の中身と違ったら（「新規」「開く」）、中身を置き換え、元に戻すの履歴を消し、カーソルを先頭に置く。
// - アセンブルの結果の印は、書き換えた後アセンブルし直すまで（buildStale）は前の結果のものを写して出しておき、
//   新しい結果が来たら作り直す。
// - 「行と桁へ移る」関数を ref で出す（問題の一覧とラベルの表から使う）。

/** カーソルの位置と行の数。桁はアセンブラと同じく符号位置で 1 から数え、タブも 1 桁。 */
export type SourceCursor = { line: number; column: number; lines: number };

/** ref で出す操作。 */
export type SourceEditorHandle = {
  /** その行と桁（符号位置で 1 から。0 なら行の頭）にカーソルを置き、見える所までスクロールして、フォーカスを移す。 */
  goTo(line: number, column: number): void;
};

export type SourceEditorProps = {
  source: string;
  /** 今のファイルの名前。エラーと行の表のうち、このファイルのものだけを出す。 */
  fileName: string;
  /** 最後にアセンブルした結果。 */
  build: Casl2xResult;
  /** 書き換えた後、まだアセンブルし直していないとき true。 */
  buildStale: boolean;
  /** 番地の列を出すか。エラーがあるとき（lines が空）は、これによらず出さない。 */
  showAddress: boolean;
  /** タブの幅。見え方だけを変え、ソースの中身は変えない。 */
  tabSize: number;
  onChange: (source: string) => void;
  onCursorChange: (cursor: SourceCursor) => void;
  ref?: Ref<SourceEditorHandle>;
};

function cursorOf(state: EditorState): SourceCursor {
  const head = state.selection.main.head;
  const line = state.doc.lineAt(head);
  return { line: line.number, column: offsetToColumn(line.text, head - line.from), lines: state.doc.lines };
}

export function SourceEditor({ source, fileName, build, buildStale, showAddress, tabSize, onChange, onCursorChange, ref }: SourceEditorProps) {
  const parent = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [tabSizeCompartment] = useState(() => new Compartment());
  const [addressCompartment] = useState(() => new Compartment());
  // CodeMirror の中から呼ぶものは、最新の props を ref で読む
  const latest = useRef({ source, fileName, build, showAddress, tabSize, onChange, onCursorChange });
  latest.current = { source, fileName, build, showAddress, tabSize, onChange, onCursorChange };
  // 今出している印の元の結果（アセンブルし直すまでは前の結果）
  const shownBuild = useRef(build);

  const addressExtension = () => (latest.current.showAddress && shownBuild.current.lines.length > 0 ? addressGutter : []);

  /** 中身が doc の新しい状態。履歴は空で、カーソルは先頭。 */
  const createState = (doc: string) =>
    EditorState.create({
      doc,
      extensions: [
        sourceExtensions(),
        tabSizeCompartment.of(EditorState.tabSize.of(latest.current.tabSize)),
        addressCompartment.of(addressExtension()),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) latest.current.onChange(update.state.doc.toString());
          if (update.docChanged || update.selectionSet) latest.current.onCursorChange(cursorOf(update.state));
        }),
      ],
    });

  /** 今の中身に合わせて、shownBuild の印を作り直す。 */
  const applyBuild = (view: EditorView) => {
    view.dispatch({
      effects: [
        setBuildMarks.of(buildMarks(view.state.doc, shownBuild.current, latest.current.fileName)),
        addressCompartment.reconfigure(addressExtension()),
      ],
    });
  };

  // 最初の描画のあとに 1 つ作り、アンマウントで壊す
  useEffect(() => {
    if (parent.current === null) return;
    const view = new EditorView({ state: createState(latest.current.source), parent: parent.current });
    viewRef.current = view;
    applyBuild(view);
    latest.current.onCursorChange(cursorOf(view.state));
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // 作るのは 1 回だけ。props の変わりは下の effect で入れる
  }, []);

  // 外からソースが変わったら（「新規」「開く」）、中身を置き換えて履歴を消す
  useEffect(() => {
    const view = viewRef.current;
    if (view === null || view.state.doc.toString() === source) return;
    view.setState(createState(source));
    applyBuild(view);
    latest.current.onCursorChange(cursorOf(view.state));
  }, [source]);

  // アセンブルし直したら、印を作り直す。待っている間は、前の結果の印を写したまま
  useEffect(() => {
    const view = viewRef.current;
    if (view === null || buildStale || shownBuild.current === build) return;
    shownBuild.current = build;
    applyBuild(view);
  }, [build, buildStale]);

  // 「番地を出す」の付け外し
  useEffect(() => {
    viewRef.current?.dispatch({ effects: addressCompartment.reconfigure(addressExtension()) });
  }, [showAddress]);

  // タブの幅
  useEffect(() => {
    viewRef.current?.dispatch({ effects: tabSizeCompartment.reconfigure(EditorState.tabSize.of(tabSize)) });
  }, [tabSize, tabSizeCompartment]);

  useImperativeHandle(
    ref,
    () => ({
      goTo(line, column) {
        const view = viewRef.current;
        if (view === null) return;
        const target = view.state.doc.line(Math.min(Math.max(line, 1), view.state.doc.lines));
        const pos = target.from + columnToOffset(target.text, Math.max(column, 1));
        view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "center" }) });
        view.focus();
      },
    }),
    [],
  );

  // 高さは置いた場所に合わせ、中でスクロールする
  return <div ref={parent} className="h-full min-h-0" />;
}
