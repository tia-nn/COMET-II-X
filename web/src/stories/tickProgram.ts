// story から使う、画面のデザインの段階 4a の tick.cas（タイマーで 1 文字ずつ画面に出す）。
// エラーのある版（8 行の #A、22 行の ld）と、エラーのない版のソースと、作り物のアセンブルの結果を作る。
// 結果は、デザインの番地と、ラベルの表と行の表の決まり（docs/design/basic/casl2x.md 2 章、3 章）に合わせて手で作る。アセンブラは動かさない。
// 本筋のコードからは import しない。

import type { Casl2xResult } from "#/core/index";

export const TICK_FILE_NAME = "tick.cas";

/** 1 行: ラベル、命令、オペランド、注釈と、その行の最初の番地と語（ワードを生まない行は undefined）。 */
type Def = { parts: [label: string, op?: string, operand?: string, comment?: string]; address?: number; words?: number[]; org?: number };

/** デザインと同じ書き方（ラベル 8 桁、命令 6 桁、注釈は 34 桁目から）で 1 行にする。 */
function format([label, op, operand, comment]: Def["parts"]): string {
  if (op === undefined) return label;
  let s = label.padEnd(8) + op.padEnd(6) + (operand ?? "");
  if (comment !== undefined) s = (s + " ").padEnd(34) + "; " + comment;
  return s.replace(/\s+$/, "");
}

const chars = (s: string) => [...s].map((c) => c.charCodeAt(0));

function defs(withErrors: boolean): Def[] {
  return [
    { parts: ["; tick.cas: タイマーで 1 文字ずつ画面に出す"] },
    { parts: ["TICK", "START", "BOOT"] },
    { parts: ["", "DC", "ILL,PRIV,DBL,0,SVC,0,0,0,TIMER", "ベクタ表（VTB は 0）"], address: 0x0000, words: [0x28, 0x2c, 0x30, 0, 0x34, 0, 0, 0, 0x50] },
    { parts: ["", "ORG", "#0010"], org: 0x0010 },
    { parts: ["BOOT", "LAD", "GR2,0", "画面の桁"], address: 0x0010, words: [0x1220, 0x0000] },
    { parts: ["", "JUMP", "LOOP"], address: 0x0012, words: [0x6400, 0x0020] },
    { parts: ["", "ORG", "#0020"], org: 0x0020 },
    { parts: ["LOOP", "LAD", withErrors ? "GR1,#A" : "GR1,10", "10 ステップで割り込む"], address: 0x0020, words: [0x1210, 0x000a] },
    { parts: ["", "ST", "GR1,#FF00", "タイマーを始める"], address: 0x0022, words: [0x1110, 0xff00] },
    { parts: ["", "EI"], address: 0x0024, words: [0xa100] },
    { parts: ["", "HLT", "", "割り込みを待つ"], address: 0x0025, words: [0xa300] },
    { parts: ["", "JUMP", "LOOP"], address: 0x0026, words: [0x6400, 0x0020] },
    { parts: ["ILL", "LAD", "GR0,#0080", "終了コード"], address: 0x0028, words: [0x1200, 0x0080] },
    { parts: ["", "JUMP", "OFF"], address: 0x002a, words: [0x6400, 0x0036] },
    { parts: ["PRIV", "LAD", "GR0,#0081"], address: 0x002c, words: [0x1200, 0x0081] },
    { parts: ["", "JUMP", "OFF"], address: 0x002e, words: [0x6400, 0x0036] },
    { parts: ["DBL", "LAD", "GR0,#0082"], address: 0x0030, words: [0x1200, 0x0082] },
    { parts: ["", "JUMP", "OFF"], address: 0x0032, words: [0x6400, 0x0036] },
    { parts: ["SVC", "LAD", "GR0,#0084"], address: 0x0034, words: [0x1200, 0x0084] },
    { parts: ["OFF", "ST", "GR0,#FF01", "電源を切る"], address: 0x0036, words: [0x1100, 0xff01] },
    { parts: ["", "ORG", "#0050"], org: 0x0050 },
    { parts: ["TIMER", withErrors ? "ld" : "LD", "GR1,MSG,GR2", "次の文字"], address: 0x0050, words: [0x1012, 0x0057] },
    { parts: ["", "ST", "GR1,#E000,GR2", "画面の 0 行目"], address: 0x0052, words: [0x1112, 0xe000] },
    { parts: ["", "LAD", "GR2,1,GR2"], address: 0x0054, words: [0x1222, 0x0001] },
    { parts: ["", "IRET"], address: 0x0056, words: [0xa000] },
    { parts: ["MSG", "DC", "'HELLO, WORLD'"], address: 0x0057, words: chars("HELLO, WORLD") },
    { parts: ["", "END"] },
  ];
}

const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, "0");

/** ソースの文字列。最後の行も改行で終える。 */
function sourceOf(withErrors: boolean): string {
  return defs(withErrors)
    .map((d) => format(d.parts) + "\n")
    .join("");
}

/** エラーのあるソース（8 行 19 桁の #A と、22 行 9 桁の ld）。 */
export const TICK_SOURCE_WITH_ERRORS = sourceOf(true);

/** エラーのないソース。 */
export const TICK_SOURCE = sourceOf(false);

/** エラーのあるソースの結果。並びはファイル、行、列の順。 */
export const TICK_BUILD_WITH_ERRORS: Casl2xResult = {
  image: null,
  programs: [],
  labels: [],
  lines: [],
  errors: [
    { file: TICK_FILE_NAME, line: 8, column: 19, message: "16 進定数は # の後に 4 桁ちょうどで書く（#A）", stage: "assemble" },
    { file: TICK_FILE_NAME, line: 22, column: 9, message: "命令コードは英大文字で書く（ld）", stage: "assemble" },
  ],
};

/** エラーのないソースの結果。イメージは番地の順の語で、行の表は命令の第 1 ワードと DC の各定数の最初のワード。 */
export const TICK_BUILD: Casl2xResult = (() => {
  const image = [`// ${TICK_FILE_NAME} をアセンブルした`, "@0000"];
  const lines: Casl2xResult["lines"] = [];
  // ラベルの表（docs/design/basic/casl2x.md 2 章）: 入口名は START の行で、番地は実行開始番地（BOOT の 0010）
  const labels: Casl2xResult["labels"] = [{ program: "TICK", name: "TICK", address: 0x0010, file: TICK_FILE_NAME, line: 2, kind: "entry" }];
  defs(false).forEach((d, i) => {
    const label = d.parts[0];
    if (d.address !== undefined && label !== "" && !label.startsWith(";")) {
      labels.push({ program: "TICK", name: label, address: d.address, file: TICK_FILE_NAME, line: i + 1, kind: "local" });
    }
    if (d.org !== undefined) image.push("@" + hex4(d.org));
    if (d.words === undefined || d.address === undefined) return;
    const address = d.address;
    d.words.forEach((w, j) => {
      image.push(j === 0 ? `${hex4(w)} // ${hex4(address)}: ${format(d.parts)}` : hex4(w));
    });
    // DC は定数ごと（ベクタ表は 1 ワードずつ、文字定数は 1 つ）、命令は第 1 ワードだけ
    const firsts = d.parts[1] === "DC" ? (d.parts[2]?.startsWith("'") ? [0] : d.words.map((_, j) => j)) : [0];
    for (const j of firsts) lines.push({ address: address + j, file: TICK_FILE_NAME, line: i + 1 });
  });
  // プログラムの表（docs/design/basic/casl2x.md 1 章）: 先頭 0000、大きさは最後のワードの次まで、実行開始は BOOT
  const size = Math.max(...defs(false).map((d) => (d.address ?? 0) + (d.words?.length ?? 0)));
  return {
    image: image.join("\n") + "\n",
    programs: [{ name: "TICK", file: TICK_FILE_NAME, line: 2, base: 0x0000, size, entry: 0x0010 }],
    labels: labels.sort((a, b) => a.address - b.address),
    lines: lines.sort((a, b) => a.address - b.address),
    errors: [],
  };
})();
