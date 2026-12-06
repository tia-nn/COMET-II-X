// ソースのパネルに出す印の計算（docs/design/basic/frontend.md 3.5 節）。React と CodeMirror を知らない関数にして、Node.js でテストする。
// - アセンブラの桁（Unicode の符号位置で 1 から。docs/design/basic/casl2x.md 4 章）と、行の文字列の UTF-16 の位置との直し
// - エラーの波線を引く項の終わり
// - 番地の列の表と、行ごとのエラー
// - 問題の一覧の右端に出す、その行の命令の語
// - アセンブル済みのワード数と、実行の画面に読み込むときの名前

import { type Casl2xError, type Casl2xLine, WebTools } from "#/core/index";

/**
 * アセンブラの桁（符号位置で 1 から）を、行の文字列の UTF-16 の位置（0 から）に直す。
 * 行の長さを超える桁は、行の終わりにする。
 */
export function columnToOffset(lineText: string, column: number): number {
  let offset = 0;
  for (let c = 1; c < column && offset < lineText.length; c++) {
    const code = lineText.codePointAt(offset) ?? 0;
    offset += code > 0xffff ? 2 : 1;
  }
  return offset;
}

/** 行の文字列の UTF-16 の位置（0 から）を、アセンブラと同じ桁（符号位置で 1 から。タブも 1 桁）に直す。 */
export function offsetToColumn(lineText: string, offset: number): number {
  let column = 1;
  for (let i = 0; i < offset && i < lineText.length; ) {
    const code = lineText.codePointAt(i) ?? 0;
    i += code > 0xffff ? 2 : 1;
    column++;
  }
  return column;
}

/**
 * from（UTF-16 の位置）から始まる項の終わり（UTF-16 の位置。その文字は含まない）。
 * 引用（'…'）の外で次に現れる空白、`,`、`;`、行の終わりのどれか。引用の中の `''` は中の `'` として扱う。
 */
export function termEnd(lineText: string, from: number): number {
  let quoted = false;
  let i = from;
  for (; i < lineText.length; i++) {
    const ch = lineText[i];
    if (ch === "'") {
      // `''` は 2 回の切り替えで元に戻るので、そのまま切り替えてよい
      quoted = !quoted;
    } else if (!quoted && (ch === " " || ch === "\t" || ch === "," || ch === ";")) {
      break;
    }
  }
  return i;
}

/** 行の表から、ファイルの行（1 から）ごとの最初のワードの番地を作る。1 行に複数あれば最も小さい番地。 */
export function lineAddresses(lines: readonly Casl2xLine[], fileName: string): Map<number, number> {
  const map = new Map<number, number>();
  for (const l of lines) {
    if (l.file !== fileName) continue;
    const before = map.get(l.line);
    if (before === undefined || l.address < before) map.set(l.line, l.address);
  }
  return map;
}

/** エラーのうち、そのファイルで行が 1 以上のものを、行（1 から）ごとにまとめる。並びは errors の順のまま。 */
export function errorsByLine(errors: readonly Casl2xError[], fileName: string): Map<number, Casl2xError[]> {
  const map = new Map<number, Casl2xError[]>();
  for (const e of errors) {
    if (e.file !== fileName || e.line < 1) continue;
    const list = map.get(e.line);
    if (list === undefined) map.set(e.line, [e]);
    else list.push(e);
  }
  return map;
}

/** 行の右に出す理由。1 行に 2 つ以上あれば、最初の理由と「ほか N 件」。 */
export function lineErrorMessage(errors: readonly Casl2xError[]): string {
  const first = errors[0];
  if (first === undefined) return "";
  return errors.length > 1 ? `${first.message} ほか ${errors.length - 1} 件` : first.message;
}

/**
 * 行の命令の語。行の頭から空白までのラベルの次の語。注釈の行や、命令のない行は空の文字列。
 * 色分け（casl2xLanguage.ts）と同じ分け方で、誤りは判定しない。
 */
export function instructionWord(lineText: string): string {
  const m = /^[^\s;]*[ \t]+([^\s;]+)/.exec(lineText);
  return m?.[1] ?? "";
}

/** イメージの語（`@` の行と注釈を除いたもの）の数。 */
export function imageWordCount(image: string): number {
  return WebTools.imageLineAddresses(image).filter((a) => a >= 0).length;
}

/** 実行の画面に読み込むときの名前。ソースの名前の拡張子を `.hex` に置き換える（例: main.cas → main.hex。5.4 節）。 */
export function hexFileName(sourceName: string): string {
  const dot = sourceName.lastIndexOf(".");
  return (dot > 0 ? sourceName.slice(0, dot) : sourceName) + ".hex";
}
