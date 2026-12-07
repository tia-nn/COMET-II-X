// story から使う、画面のデザインの段階 4b のプロジェクト「kernel」（5 つのファイル）。
// ソースはデザインのもの。リンクの結果は、デザインと同じ簡単な命令の表でここで組み立てる（アセンブラは動かさない）。
// 表の形は docs/design/basic/casl2x.md 1〜3 章（プログラムの表、ラベルの表、行の表）に合わせる。イメージは番地の順の語に注釈を付けた簡単な形。
// 本筋のコードからは import しない。

import type { Casl2xError, Casl2xLabel, Casl2xLine, Casl2xProgram, Casl2xResult } from "#/core/index";
import type { FakeEditorState } from "#/stories/fakeEditor";

/** 1 行: [注釈の行] か [ラベル, 命令, オペランド, 注釈]。 */
type Parts = [label: string, op?: string, operand?: string, comment?: string];

function sources(asmError: boolean): Record<string, Parts[]> {
  return {
    "kernel/boot.cas": [
      ["; boot.cas: ベクタ表と起動"],
      ["KERNEL", "START", "BOOT"],
      ["", "DC", "ILL,PRIV,DBL,0,SVCH,0,0,0,TIMER", "ベクタ表（VTB は 0）"],
      ["", "DS", "7"],
      ["BOOT", "LAD", "GR1,MSG"],
      ["", "CALL", "PUTS"],
      ["", "LAD", "GR1,10", "10 ステップで割り込む"],
      ["", "ST", "GR1,#FF00", "タイマーを始める"],
      ["", "EI"],
      ["LOOP", "HLT", "", "割り込みを待つ"],
      ["", "JUMP", "LOOP"],
      ["MSG", "DC", "'BOOT',0"],
      ["", "END"],
    ],
    "kernel/trap.cas": [
      ["; trap.cas: 例外と割り込みの入口"],
      ["TRAP", "START"],
      ["", "GLOBAL", "ILL,PRIV,DBL,SVCH,TIMER"],
      ["ILL", "LAD", "GR0,#0080", "終了コード"],
      ["", "JUMP", "OFF"],
      ["PRIV", "LAD", "GR0,#0081"],
      ["", "JUMP", "OFF"],
      ["DBL", "LAD", "GR0,#0082"],
      ["", "JUMP", "OFF"],
      ["SVCH", "LAD", asmError ? "GR0,#84" : "GR0,#0084"],
      ["OFF", "ST", "GR0,#FF01", "電源を切る"],
      ["TIMER", "LAD", "GR1,10"],
      ["", "ST", "GR1,#FF00", "次の割り込み"],
      ["", "CALL", "TICK"],
      ["", "IRET"],
      ["", "END"],
    ],
    "lib/putc.cas": [
      ["; putc.cas: 画面に文字を出す"],
      ["PUTC", "START"],
      ["", "GLOBAL", "PUTS"],
      ["", "ST", "GR1,#E000,GR7", "GR7 は画面の桁"],
      ["", "LAD", "GR7,1,GR7"],
      ["", "RET"],
      ["PUTS", "PUSH", "0,GR2", "GR1 の番地から 0 の前まで"],
      ["", "LD", "GR2,GR1"],
      ["PLOOP", "LD", "GR1,0,GR2"],
      ["", "JZE", "PEND"],
      ["", "CALL", "PUTC"],
      ["", "LAD", "GR2,1,GR2"],
      ["", "JUMP", "PLOOP"],
      ["PEND", "POP", "GR2"],
      ["", "RET"],
      ["", "END"],
    ],
    "lib/wait.cas": [
      ["; wait.cas: しばらく待つ"],
      ["WAIT", "START"],
      ["", "PUSH", "0,GR1"],
      ["", "LAD", "GR1,100"],
      ["WLOOP", "LAD", "GR1,-1,GR1"],
      ["", "JNZ", "WLOOP"],
      ["", "POP", "GR1"],
      ["", "RET"],
      ["", "END"],
    ],
    "user/tick.cas": [
      ["; tick.cas: 割り込みのたびに 1 文字ずつ出す"],
      ["TICK", "START"],
      ["", "LD", "GR1,MSG,GR6", "次の文字"],
      ["", "JZE", "DONE"],
      ["", "CALL", "PUTC"],
      ["", "LAD", "GR6,1,GR6"],
      ["", "CALL", "WAIT"],
      ["DONE", "RET"],
      ["MSG", "DC", "'HELLO, WORLD',0"],
      ["", "END"],
    ],
  };
}

export const KERNEL_PATHS = ["kernel/boot.cas", "kernel/trap.cas", "lib/putc.cas", "lib/wait.cas", "user/tick.cas"];

/** デザインと同じ書き方（ラベル 8 桁、命令 6 桁（6 文字の命令は後に空白 1 つ）、注釈は 34 桁目から）で 1 行にする。 */
function format([label, op, operand, comment]: Parts): string {
  if (op === undefined) return label;
  let s = label.padEnd(8) + (op.length >= 6 ? `${op} ` : op.padEnd(6)) + (operand ?? "");
  if (comment !== undefined) s = `${s} `.padEnd(34) + "; " + comment;
  return s.replace(/\s+$/, "");
}

/** ファイルの中身（最後の行も改行で終える）。 */
function textOf(lines: Parts[]): string {
  return lines.map((p) => format(p) + "\n").join("");
}

const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, "0");

/** 語。値が決まっているか、ラベルや数を指す。 */
type Word = { value: number } | { ref: string };

type Assembled = {
  path: string;
  name: string;
  startLabel: string | undefined;
  globals: string[];
  /** ラベルとプログラムの頭からの番地、定義した行。 */
  labels: Map<string, { offset: number; line: number }>;
  /** 語を生む行: 頭からの番地、行、語、行の表に載せる語の位置。 */
  rows: { offset: number; line: number; parts: Parts; words: Word[]; firsts: number[] }[];
  size: number;
};

const ONE: Record<string, number> = { RET: 0x8100, IRET: 0xa000, EI: 0xa100, HLT: 0xa300 };
const OPS: Record<string, [number, number?]> = {
  LD: [0x10, 0x14],
  ST: [0x11],
  LAD: [0x12],
  JNZ: [0x62],
  JZE: [0x63],
  JUMP: [0x64],
  PUSH: [0x70],
  CALL: [0x80],
};
const NO_REGISTER = new Set(["JNZ", "JZE", "JUMP", "PUSH", "CALL"]);
const isGR = (s: string | undefined) => s !== undefined && /^GR[0-7]$/.test(s);
const gr = (s: string | undefined) => (s === undefined ? 0 : Number(s[2]));

function splitOperands(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (const ch of s) {
    if (ch === "'") quoted = !quoted;
    if (ch === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (s !== "") out.push(cur);
  return out;
}

function assemble(path: string, lines: Parts[]): Assembled {
  const a: Assembled = { path, name: "", startLabel: undefined, globals: [], labels: new Map(), rows: [], size: 0 };
  let pc = 0;
  lines.forEach((parts, i) => {
    const [label, op, operand] = parts;
    if (op === undefined) return;
    const ops = splitOperands(operand ?? "");
    const line = i + 1;
    if (op === "START") {
      a.name = label;
      a.startLabel = ops[0];
      a.labels.set(label, { offset: 0, line });
      return;
    }
    if (label !== "") a.labels.set(label, { offset: pc, line });
    if (op === "GLOBAL") a.globals.push(...ops);
    else if (op === "DS") pc += Number(ops[0]);
    else if (op === "DC") {
      const words: Word[] = [];
      const firsts: number[] = [];
      for (const o of ops) {
        firsts.push(words.length);
        if (o.startsWith("'")) for (const c of o.slice(1, -1)) words.push({ value: c.charCodeAt(0) });
        else words.push({ ref: o });
      }
      a.rows.push({ offset: pc, line, parts, words, firsts });
      pc += words.length;
    } else if (op !== "END") {
      const words: Word[] = [];
      const one = ONE[op];
      const code = OPS[op];
      if (one !== undefined) words.push({ value: one });
      else if (op === "POP") words.push({ value: 0x7100 | (gr(ops[0]) << 4) });
      else if (code === undefined) throw new Error(`表にない命令 ${op}`);
      else if (NO_REGISTER.has(op)) words.push({ value: (code[0] << 8) | gr(ops[1]) }, { ref: ops[0] ?? "" });
      else if (isGR(ops[1]) && code[1] !== undefined) words.push({ value: (code[1] << 8) | (gr(ops[0]) << 4) | gr(ops[1]) });
      else words.push({ value: (code[0] << 8) | (gr(ops[0]) << 4) | gr(ops[2]) }, { ref: ops[1] ?? "" });
      a.rows.push({ offset: pc, line, parts, words, firsts: [0] });
      pc += words.length;
    }
  });
  a.size = pc;
  // 入口名は実行開始番地（START のオペランドのラベル）を指す
  const start = a.startLabel === undefined ? undefined : a.labels.get(a.startLabel);
  const entry = a.labels.get(a.name);
  if (start !== undefined && entry !== undefined) entry.offset = start.offset;
  return a;
}

/** リンクの順のファイルを並べてリンクした結果。 */
function link(order: string[], all: Record<string, Parts[]>): Casl2xResult {
  const assembled = order.map((p) => assemble(p, all[p] ?? []));
  const bases: number[] = [];
  let base = 0;
  for (const a of assembled) {
    bases.push(base);
    base += a.size;
  }
  // 公開名（入口名と GLOBAL）
  const publics = new Map<string, number>();
  assembled.forEach((a, i) => {
    for (const [name, l] of a.labels) if (name === a.name || a.globals.includes(name)) publics.set(name, (bases[i] ?? 0) + l.offset);
  });
  const programs: Casl2xProgram[] = [];
  const labels: Casl2xLabel[] = [];
  const lines: Casl2xLine[] = [];
  const image = [`// ${order.join(", ")} をリンクした`, "@0000"];
  assembled.forEach((a, i) => {
    const b = bases[i] ?? 0;
    const entry = b + (a.labels.get(a.name)?.offset ?? 0);
    programs.push({ name: a.name, file: a.path, line: a.labels.get(a.name)?.line ?? 1, base: b, size: a.size, entry });
    for (const [name, l] of a.labels) {
      const kind = name === a.name ? "entry" : a.globals.includes(name) ? "global" : "local";
      labels.push({ program: a.name, name, address: b + l.offset, file: a.path, line: l.line, kind });
    }
    let next = b;
    for (const r of a.rows) {
      const address = b + r.offset;
      // DS で空けた分は 0 で埋める
      for (; next < address; next++) image.push("0000");
      r.words.forEach((w, j) => {
        const value = "value" in w ? w.value : resolve(w.ref, a, b, publics);
        image.push(j === 0 ? `${hex4(value)} // ${hex4(address)}: ${format(r.parts)}` : hex4(value));
      });
      for (const j of r.firsts) lines.push({ address: address + j, file: a.path, line: r.line });
      next = address + r.words.length;
    }
  });
  return {
    image: image.join("\n") + "\n",
    programs,
    labels: labels.sort((x, y) => x.address - y.address),
    lines: lines.sort((x, y) => x.address - y.address),
    errors: [],
  };
}

function resolve(ref: string, a: Assembled, base: number, publics: Map<string, number>): number {
  if (/^#[0-9A-F]{4}$/.test(ref)) return Number.parseInt(ref.slice(1), 16);
  if (/^-?\d+$/.test(ref)) return Number(ref) & 0xffff;
  const local = a.labels.get(ref);
  if (local !== undefined) return base + local.offset;
  return publics.get(ref) ?? 0;
}

const SOURCES = sources(false);
const SOURCES_WITH_ASM_ERROR = sources(true);
const filesOf = (src: Record<string, Parts[]>) => Object.fromEntries(KERNEL_PATHS.map((p) => [p, textOf(src[p] ?? [])]));

/** デザインの段階 4b のリンク済み（5 つのファイルをこの順にリンク）。 */
export const KERNEL_BUILD: Casl2xResult = link(KERNEL_PATHS, SOURCES);

/** デザインの段階 4b のリンク済みの状態（kernel/boot.cas を選んでいる）。 */
export const KERNEL_EDITOR: FakeEditorState = {
  projectName: "kernel",
  files: filesOf(SOURCES),
  link: KERNEL_PATHS,
  selected: "kernel/boot.cas",
  build: KERNEL_BUILD,
};

const failed = (errors: Casl2xError[]): Casl2xResult => ({ image: null, programs: [], labels: [], lines: [], errors });

/** デザインの「アセンブルのエラー」: kernel/trap.cas の 10 行の #84（16 進定数が 4 桁でない）。kernel/trap.cas を選んでいる。 */
export const KERNEL_EDITOR_ASSEMBLE_ERROR: FakeEditorState = {
  ...KERNEL_EDITOR,
  files: filesOf(SOURCES_WITH_ASM_ERROR),
  selected: "kernel/trap.cas",
  dirty: true,
  build: failed([{ file: "kernel/trap.cas", line: 10, column: 19, message: "16 進定数は # の後に 4 桁ちょうどで書く（#84）", stage: "assemble" }]),
};

/** デザインの「リンクのエラー」: lib/wait.cas をリンクの順から外したので、user/tick.cas の WAIT が解決できない。user/tick.cas を選んでいる。 */
export const KERNEL_EDITOR_LINK_ERROR: FakeEditorState = {
  ...KERNEL_EDITOR,
  link: KERNEL_PATHS.filter((p) => p !== "lib/wait.cas"),
  selected: "user/tick.cas",
  dirty: true,
  build: failed([{ file: "user/tick.cas", line: 7, column: 15, message: "連係できない。WAIT はどのプログラムの公開名でもない", stage: "link" }]),
};
