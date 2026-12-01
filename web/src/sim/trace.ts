// トレースの行の解析（docs/design/frontend.md 3.6 節、シミュレータ仕様 2 章）。React に依存しない。

import { hex, hexWord } from "#/sim/format";
import type { TraceView } from "#/sim/TraceBuffer";

/** 命令の行（シミュレータ仕様 2.1 節）。 */
export type InstructionLine = {
  kind: "inst";
  /** 通し番号（1 から）。 */
  n: number;
  /** その命令の番地（実行前の PR）。 */
  pr: number;
  /** 命令ワード（1 つか 2 つ）。 */
  iw: readonly number[];
  /** 命令が完了した後の GR0〜GR7。 */
  gr: readonly number[];
  sp: number;
  fr: number;
  /** 書いたメモリ。書かなければ undefined。 */
  mw: { address: number; value: number } | undefined;
};

/** 停止の行（シミュレータ仕様 2.2 節）。 */
export type HaltLine = { kind: "halt"; reason: string };

/** トラップの行（シミュレータ仕様 2.3 節。段階 2 から）。 */
export type TrapLine = {
  kind: "trap";
  /** ベクタ番号（CPU 仕様 2.4 節）。 */
  vector: number;
  /** 進入が終わった後の PR（ハンドラの番地）、SP、FR。 */
  pr: number;
  sp: number;
  fr: number;
  /** トラップフレームに積んだ 4 ワード。積んだ順（番地の大きい方から）。 */
  mw: readonly { address: number; value: number }[];
};

export type TraceLine = InstructionLine | HaltLine | TrapLine;

/**
 * ある行を出した時点の GR、SP、FR。「更新」欄とモードの列は、1 つ前の行のこれと比べて作る。
 * トラップの行は GR を出さないので、GR はその前の命令の行から引き継ぐ。分からなければ undefined。
 */
export type TraceState = { gr: readonly number[] | undefined; sp: number; fr: number };

const HEX4 = "[0-9A-F]{4}";
const INSTRUCTION = new RegExp(
  `^#(\\d+) PR=(${HEX4}) IW=(${HEX4}(?:,${HEX4})?) GR=(${HEX4}(?:,${HEX4}){7}) SP=(${HEX4}) FR=([0-9A-F]{2}) MW=(-|${HEX4}:${HEX4})$`,
);
const HALT = /^HALT (\S+)$/;
const MW_PAIR = `${HEX4}:${HEX4}`;
const TRAP = new RegExp(`^TRAP V=([0-9A-F]{2}) PR=(${HEX4}) SP=(${HEX4}) FR=([0-9A-F]{2}) MW=(${MW_PAIR}(?:,${MW_PAIR}){3})$`);

function word(s: string): number {
  return parseInt(s, 16);
}

/** 1 行を解析する。命令の行、停止の行、トラップの行のどれの形でもなければ undefined。 */
export function parseTraceLine(line: string): TraceLine | undefined {
  const inst = INSTRUCTION.exec(line);
  if (inst !== null) {
    const [, n, pr, iw, gr, sp, fr, mw] = inst;
    return {
      kind: "inst",
      n: parseInt(n, 10),
      pr: word(pr),
      iw: iw.split(",").map(word),
      gr: gr.split(",").map(word),
      sp: word(sp),
      fr: word(fr),
      mw: mw === "-" ? undefined : { address: word(mw.slice(0, 4)), value: word(mw.slice(5)) },
    };
  }
  const halt = HALT.exec(line);
  if (halt !== null) {
    return { kind: "halt", reason: halt[1] };
  }
  const trap = TRAP.exec(line);
  if (trap !== null) {
    const [, v, pr, sp, fr, mw] = trap;
    return {
      kind: "trap",
      vector: parseInt(v, 16),
      pr: word(pr),
      sp: word(sp),
      fr: word(fr),
      mw: mw.split(",").map((pair) => ({ address: word(pair.slice(0, 4)), value: word(pair.slice(5)) })),
    };
  }
  return undefined;
}

/**
 * 直前の書き込みの番地（メモリのダンプとスタックの強調。docs/design/frontend.md 4.3 節、4.4 節、3.6 節）。
 * 最新の命令の行かトラップの行の MW 欄から取る。停止の行と、解析できない行は飛ばす。
 * 命令の行なら 0 か 1 つ、トラップの行なら積んだ 4 ワード（積んだ順）。なければ空。
 */
export function latestWrites(trace: TraceView): number[] {
  for (let i = trace.length - 1; i >= 0; i--) {
    const parsed = parseTraceLine(trace.at(i) ?? "");
    if (parsed?.kind === "inst") {
      return parsed.mw === undefined ? [] : [parsed.mw.address];
    }
    if (parsed?.kind === "trap") {
      return parsed.mw.map((write) => write.address);
    }
  }
  return [];
}

/**
 * index 番目の行より前の状態。いちばん近い命令の行かトラップの行から SP と FR を、いちばん近い命令の行から GR を取る。
 * 前に命令の行もトラップの行もなければ undefined。
 */
export function stateBefore(trace: TraceView, index: number): TraceState | undefined {
  let state: TraceState | undefined;
  for (let i = index - 1; i >= 0; i--) {
    const parsed = parseTraceLine(trace.at(i) ?? "");
    if (parsed?.kind === "inst") {
      return state === undefined ? { gr: parsed.gr, sp: parsed.sp, fr: parsed.fr } : { ...state, gr: parsed.gr };
    }
    if (parsed?.kind === "trap" && state === undefined) {
      state = { gr: undefined, sp: parsed.sp, fr: parsed.fr };
    }
  }
  return state;
}

/**
 * 最新のステップを実行する前の状態（レジスタのパネルの強調。docs/design/frontend.md 4.2 節）。
 * 最新の命令の行かトラップの行の、1 つ前の行（命令の行かトラップの行）までの状態。停止の行と、解析できない行は飛ばす。
 * 最新の行も、その前の行もなければ undefined。
 */
export function stateBeforeLatest(trace: TraceView): TraceState | undefined {
  for (let i = trace.length - 1; i >= 0; i--) {
    const kind = parseTraceLine(trace.at(i) ?? "")?.kind;
    if (kind === "inst" || kind === "trap") {
      return stateBefore(trace, i);
    }
  }
  return undefined;
}

/** リセット時の GR、SP、FR（CPU 仕様 5.7 節）。通し番号 1 の行の「更新」欄はこれと比べる。 */
const RESET = { gr: [0, 0, 0, 0, 0, 0, 0, 0], sp: 0xe000, fr: 0 } as const;

/** FR の PL のビット（CPU 仕様 3 章）。1 ならユーザーモード。 */
const PL = 0x10;

/** 実行のモード。 */
export type Mode = "privileged" | "user";

function modeOf(fr: number): Mode {
  return (fr & PL) !== 0 ? "user" : "privileged";
}

/** その行を出した後の状態。トラップの行は GR を変えないので、前の状態の GR を引き継ぐ。 */
export function nextState(previous: TraceState | undefined, line: InstructionLine | TrapLine): TraceState {
  return line.kind === "inst" ? { gr: line.gr, sp: line.sp, fr: line.fr } : { gr: previous?.gr, sp: line.sp, fr: line.fr };
}

/**
 * 命令の行の「更新」欄（docs/design/frontend.md 4.6 節、3.6 節）。1 つ前の行（命令の行かトラップの行）と比べて、
 * 変わった GR、SP、FR を「GR1 ← 0005」「SP ← DFFF」「FR ← 01」の形で並べる。PR は並べない。
 * 前の行がなければ、通し番号 1 の行はリセット時の値と比べ、それ以外は undefined（比べられない）を返す。
 * 前の行がトラップの行で、その前の命令の行も残っていなければ、GR が分からないので undefined を返す。
 */
export function instructionUpdates(previous: TraceState | undefined, line: InstructionLine): string[] | undefined {
  const before = previous ?? (line.n === 1 ? RESET : undefined);
  if (before === undefined) {
    return undefined;
  }
  const gr = before.gr;
  if (gr === undefined) {
    return undefined;
  }
  const updates: string[] = [];
  line.gr.forEach((value, i) => {
    if (value !== gr[i]) {
      updates.push(`GR${i} ← ${hexWord(value)}`);
    }
  });
  if (line.sp !== before.sp) {
    updates.push(`SP ← ${hexWord(line.sp)}`);
  }
  if (line.fr !== before.fr) {
    updates.push(`FR ← ${hex(line.fr, 2)}`);
  }
  return updates;
}

/**
 * トラップの行の「更新」欄。1 つ前の行と比べて、変わった SP、FR を命令の行と同じ形で並べる。
 * 進入で GR は変わらず、PR は並べない。前の行がなければ undefined（比べられない）。
 */
export function trapUpdates(previous: TraceState | undefined, line: TrapLine): string[] | undefined {
  if (previous === undefined) {
    return undefined;
  }
  const updates: string[] = [];
  if (line.sp !== previous.sp) {
    updates.push(`SP ← ${hexWord(line.sp)}`);
  }
  if (line.fr !== previous.fr) {
    updates.push(`FR ← ${hex(line.fr, 2)}`);
  }
  return updates;
}

/**
 * 命令の行の「モード」列。その命令を実行したときのモードで、1 つ前の行の FR の PL から決める。
 * 前の行がなければ、通し番号 1 の行はリセット時の特権モード、それ以外は undefined（分からない）。
 */
export function instructionMode(previous: TraceState | undefined, line: InstructionLine): Mode | undefined {
  if (previous !== undefined) {
    return modeOf(previous.fr);
  }
  return line.n === 1 ? modeOf(RESET.fr) : undefined;
}

/** トラップの行の「モード」列。進入した後のモード（進入で PL は 0 になるので、特権）。 */
export function trapMode(line: TrapLine): Mode {
  return modeOf(line.fr);
}

/** 割り込み（ベクタ 8〜15。CPU 仕様 2.4 節）のベクタか。トレースの表で「トラップ」ではなく「割り込み」と書く。 */
export function isInterrupt(vector: number): boolean {
  return vector >= 8 && vector <= 15;
}

/**
 * 最新のステップで受け付けた割り込みのベクタ（メモリのパネルの割り込みの要求。docs/design/frontend.md 4.3 節）。
 * 最新の命令の行かトラップの行が、割り込み（ベクタ 8〜15）のトラップの行なら、そのベクタ。そうでなければ undefined。
 * 停止の行と、解析できない行は飛ばす。
 */
export function latestInterrupt(trace: TraceView): number | undefined {
  for (let i = trace.length - 1; i >= 0; i--) {
    const parsed = parseTraceLine(trace.at(i) ?? "");
    if (parsed?.kind === "inst") {
      return undefined;
    }
    if (parsed?.kind === "trap") {
      return isInterrupt(parsed.vector) ? parsed.vector : undefined;
    }
  }
  return undefined;
}

/** ベクタ番号の原因（CPU 仕様 2.4 節）。 */
export function vectorName(vector: number): string {
  switch (vector) {
    case 0:
      return "不正命令";
    case 1:
      return "特権違反";
    case 2:
      return "ダブルフォルト";
    case 3:
      return "ページフォールト";
    case 4:
      return "SVC";
    case 8:
      return "タイマー";
    default:
      return vector >= 9 && vector <= 15 ? "外部割り込み" : "予約";
  }
}
