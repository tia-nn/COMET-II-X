// ソースの編集の部分（SourceEditor）に入れる CodeMirror の拡張（docs/design/basic/frontend.md 3.5 節）。
// - アセンブルの結果の印（エラーの行、波線、行の右の理由、エラーの印の列、番地の列）を StateField に持つ。
//   新しい結果は setBuildMarks で入れ替え、それまでは書き換えに合わせて位置を写す（アセンブルし直すまでの 300ms のちらつきを避けるため）。
// - 行の地（エラーの行は red-50、カーソルの行は blue-50。エラーが勝つ）は、選択の範囲より下の層に描く。
//   行の要素に地を塗ると、選択の範囲（drawSelection の層）が隠れるため。左の列には同じ色を gutterLineClass で塗る。
// - 見た目は Tailwind のクラスで付け、CodeMirror の中の要素（カーソル、列の枠など）だけを theme で Tailwind のトークンの変数を使って上書きする。

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { type EditorState, type Extension, RangeSet, StateEffect, StateField, type Text } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  GutterMarker,
  gutter,
  gutterLineClass,
  keymap,
  layer,
  lineNumberMarkers,
  lineNumbers,
  RectangleMarker,
  WidgetType,
} from "@codemirror/view";
import { createErrorIconElement } from "#/components/icon/ErrorIcon";
import type { Casl2xResult } from "#/core/index";
import { casl2xLanguage } from "#/editor/casl2xLanguage";
import { columnToOffset, errorsByLine, lineAddresses, lineErrorMessage, termEnd } from "#/editor/sourceMarks";
import { hexWord } from "#/viewModel/format";

// ---- アセンブルの結果の印 ----

/** 番地の列の印。4 桁の 16 進。 */
class AddressMarker extends GutterMarker {
  constructor(readonly address: number) {
    super();
  }
  eq(other: AddressMarker): boolean {
    return other.address === this.address;
  }
  toDOM(): Node {
    return document.createTextNode(hexWord(this.address));
  }
}

/** エラーの印の列の印。 */
class ErrorMarker extends GutterMarker {
  eq(): boolean {
    return true;
  }
  toDOM(): Node {
    const box = document.createElement("span");
    box.className = "flex h-full items-center justify-center";
    box.appendChild(createErrorIconElement(14));
    return box;
  }
}
const errorMarker = new ErrorMarker();

/** 行の右に出す理由。 */
class ErrorMessageWidget extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  eq(other: ErrorMessageWidget): boolean {
    return other.text === this.text;
  }
  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = "ml-6 whitespace-nowrap font-sans text-xs text-red-800";
    span.textContent = this.text;
    return span;
  }
}

/** エラーの所の波線。 */
const errorTermMark = Decoration.mark({ class: "underline decoration-red-600 decoration-wavy decoration-1 underline-offset-4" });

/** アセンブルの結果から作った印。どれもソースの位置に結び付き、書き換えに合わせて写す。 */
export type BuildMarks = {
  /** 波線と行の右の理由。 */
  decorations: DecorationSet;
  /** エラーのある行の頭に置いた印。エラーの印の列と、行の地に使う。 */
  errorLines: RangeSet<GutterMarker>;
  /** 番地のある行の頭に置いた印。 */
  addresses: RangeSet<GutterMarker>;
};

const emptyMarks: BuildMarks = { decorations: Decoration.none, errorLines: RangeSet.empty, addresses: RangeSet.empty };

/** 印を新しい結果のものに入れ替える。 */
export const setBuildMarks = StateEffect.define<BuildMarks>();

export const buildMarksField = StateField.define<BuildMarks>({
  create: () => emptyMarks,
  update(marks, tr) {
    for (const e of tr.effects) {
      if (e.is(setBuildMarks)) return e.value;
    }
    if (!tr.docChanged) return marks;
    return {
      decorations: marks.decorations.map(tr.changes),
      errorLines: marks.errorLines.map(tr.changes),
      addresses: marks.addresses.map(tr.changes),
    };
  },
  provide: (field) => EditorView.decorations.from(field, (marks) => marks.decorations),
});

/** アセンブルの結果と、それをアセンブルしたときのソースから、印を作る。 */
export function buildMarks(doc: Text, build: Casl2xResult, fileName: string): BuildMarks {
  const decorations = [];
  const errorLines = [];
  for (const [no, errors] of errorsByLine(build.errors, fileName)) {
    if (no > doc.lines) continue;
    const line = doc.line(no);
    errorLines.push(errorMarker.range(line.from));
    for (const e of errors) {
      if (e.column < 1) continue;
      const from = columnToOffset(line.text, e.column);
      const to = termEnd(line.text, from);
      if (to > from) decorations.push(errorTermMark.range(line.from + from, line.from + to));
    }
    decorations.push(Decoration.widget({ widget: new ErrorMessageWidget(lineErrorMessage(errors)), side: 1 }).range(line.to));
  }
  const addresses = [];
  for (const [no, address] of lineAddresses(build.lines, fileName)) {
    if (no > doc.lines) continue;
    addresses.push(new AddressMarker(address).range(doc.line(no).from));
  }
  return {
    decorations: Decoration.set(decorations, true),
    errorLines: RangeSet.of(errorLines, true),
    addresses: RangeSet.of(addresses, true),
  };
}

/** その行（from から to）にある最初の印。書き換えで 1 行に 2 つ寄っても、1 つだけ出す。 */
function firstMarker(set: RangeSet<GutterMarker>, from: number, to: number): GutterMarker | null {
  let found: GutterMarker | null = null;
  set.between(from, to, (_from, _to, value) => {
    found = value;
    return false;
  });
  return found;
}

function hasErrorAt(state: EditorState, from: number, to: number): boolean {
  return firstMarker(state.field(buildMarksField).errorLines, from, to) !== null;
}

const marksChanged = (update: { startState: EditorState; state: EditorState }) =>
  update.startState.field(buildMarksField) !== update.state.field(buildMarksField);

// ---- 左の列 ----

/** エラーの印の列（幅 22px）。 */
const errorGutter = gutter({
  class: "w-5.5",
  lineMarker: (view, line) => firstMarker(view.state.field(buildMarksField).errorLines, line.from, line.to),
  lineMarkerChange: marksChanged,
});

/** 番地の列（幅 52px）。番地を出さないとき、エラーがあるときは列ごと外す（SourceEditor が付け外しする）。 */
export const addressGutter = gutter({
  class: "w-13 pl-2.5 text-xs text-gray-400",
  lineMarker: (view, line) => firstMarker(view.state.field(buildMarksField).addresses, line.from, line.to),
  lineMarkerChange: marksChanged,
});

/** 左の列の要素に付けるクラス。 */
class LineClassMarker extends GutterMarker {
  constructor(readonly elementClass: string) {
    super();
  }
  eq(other: LineClassMarker): boolean {
    return other.elementClass === this.elementClass;
  }
}
const errorLineClass = new LineClassMarker("bg-red-50");
const cursorLineClass = new LineClassMarker("bg-blue-50");
const cursorLineNumberClass = new LineClassMarker("font-semibold text-gray-900");

/** カーソルの行（主な選択の head の行）。 */
function cursorLine(state: EditorState) {
  return state.doc.lineAt(state.selection.main.head);
}

/** 左の列の地。エラーの行は red-50、カーソルの行（エラーがなければ）は blue-50。 */
const gutterBackground = gutterLineClass.compute(["selection", buildMarksField], (state) => {
  const ranges = [];
  const cursor = cursorLine(state);
  const marks = state.field(buildMarksField);
  let cursorHasError = false;
  marks.errorLines.between(0, state.doc.length, (from) => {
    const line = state.doc.lineAt(from);
    if (line.number === cursor.number) cursorHasError = true;
    ranges.push(errorLineClass.range(line.from));
  });
  if (!cursorHasError) ranges.push(cursorLineClass.range(cursor.from));
  return RangeSet.of(ranges, true);
});

/** カーソルの行の行番号は gray-900 の太字。 */
const cursorLineNumber = lineNumberMarkers.compute(["selection"], (state) => RangeSet.of([cursorLineNumberClass.range(cursorLine(state).from)]));

// ---- 本文の行の地 ----

/** 行の地を、選択の範囲より下の層に描く。drawSelection より後に置くと、その層の下になる。 */
const lineBackgroundLayer = layer({
  above: false,
  markers(view) {
    const { state } = view;
    const scroll = view.scrollDOM.getBoundingClientRect();
    const content = view.contentDOM.getBoundingClientRect();
    const baseLeft = scroll.left - view.scrollDOM.scrollLeft;
    const baseTop = scroll.top - view.scrollDOM.scrollTop;
    const markers: RectangleMarker[] = [];
    const add = (pos: number, className: string) => {
      const block = view.lineBlockAt(pos);
      markers.push(new RectangleMarker(className, content.left - baseLeft, view.documentTop + block.top - baseTop, content.width, block.height));
    };
    const cursor = cursorLine(state);
    if (!hasErrorAt(state, cursor.from, cursor.to)) add(cursor.from, "bg-blue-50");
    const { from, to } = view.viewport;
    state.field(buildMarksField).errorLines.between(from, to, (pos) => {
      add(pos, "bg-red-50");
    });
    return markers;
  },
  update: (update) => update.docChanged || update.selectionSet || update.viewportChanged || marksChanged(update),
});

// ---- 見た目 ----

// CodeMirror の中の要素だけをここで上書きする。値は Tailwind のトークンの変数（--spacing は 4px）
const theme = EditorView.theme({
  "&": { height: "100%", backgroundColor: "var(--color-white)", color: "var(--color-gray-900)" },
  "&.cm-focused": { outline: "none" },
  // 字は IBM Plex Mono の 14px、行の高さ 24px
  ".cm-scroller": { fontFamily: "var(--font-mono)", fontSize: "var(--text-sm)", lineHeight: "calc(var(--spacing) * 6)" },
  ".cm-content": { padding: "calc(var(--spacing) * 2) 0" },
  ".cm-line": { padding: "0 calc(var(--spacing) * 3.5) 0 calc(var(--spacing) * 3)" },
  ".cm-gutters": { backgroundColor: "var(--color-white)", border: "none", color: "var(--color-gray-400)" },
  // 行番号は 12px、幅 28px の右寄せ
  ".cm-lineNumbers": { fontSize: "var(--text-xs)" },
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "calc(var(--spacing) * 7)", padding: "0" },
  // カーソルは blue-600 の 2px の縦線
  ".cm-cursor, .cm-dropCursor": { borderLeft: "2px solid var(--color-blue-600)", marginLeft: "-1px" },
});

// ---- キーボード ----

/** Tab キーは、カーソルの所（選択があればそれと置き換えて）にタブの文字を入れる。空白には直さない。 */
function insertTabCharacter(view: EditorView): boolean {
  view.dispatch(view.state.replaceSelection("\t"), { scrollIntoView: true, userEvent: "input" });
  return true;
}

/**
 * 付け外ししない拡張のすべて。Esc の直後の Tab と Shift+Tab でフォーカスを移すのは、CodeMirror の決まりのまま。
 * 番地の列（addressGutter）とタブの幅は SourceEditor が Compartment で付け外しする。
 */
export function sourceExtensions(): Extension {
  return [
    history(),
    drawSelection(),
    lineBackgroundLayer,
    keymap.of([{ key: "Tab", run: insertTabCharacter }, ...defaultKeymap, ...historyKeymap]),
    casl2xLanguage(),
    buildMarksField,
    errorGutter,
    lineNumbers(),
    cursorLineNumber,
    gutterBackground,
    theme,
    EditorView.contentAttributes.of({ "aria-label": "ソースの編集" }),
  ];
}
