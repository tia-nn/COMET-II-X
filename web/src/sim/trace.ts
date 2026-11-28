// トレースの行の解析（docs/design/frontend.md 4.4 節、シミュレータ仕様 2 章）。React に依存しない。

import type { TraceView } from "./TraceBuffer";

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

export type TraceLine = InstructionLine | HaltLine;

const HEX4 = "[0-9A-F]{4}";
const INSTRUCTION = new RegExp(
  `^#(\\d+) PR=(${HEX4}) IW=(${HEX4}(?:,${HEX4})?) GR=(${HEX4}(?:,${HEX4}){7}) SP=(${HEX4}) FR=([0-9A-F]{2}) MW=(-|${HEX4}:${HEX4})$`,
);
const HALT = /^HALT (\S+)$/;

function word(s: string): number {
  return parseInt(s, 16);
}

/** 1 行を解析する。段階 1 の形（命令の行、停止の行）でなければ undefined。 */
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
  return undefined;
}

/**
 * 最新の命令の行と、その 1 つ前の命令の行。停止の行と、解析できない行は飛ばす。
 * なければ undefined（前の行がリングバッファから捨てられたときも）。
 */
export function latestInstructions(trace: TraceView): { latest?: InstructionLine; previous?: InstructionLine } {
  const found: InstructionLine[] = [];
  for (let i = trace.length - 1; i >= 0 && found.length < 2; i--) {
    const line = trace.at(i);
    const parsed = line === undefined ? undefined : parseTraceLine(line);
    if (parsed?.kind === "inst") {
      found.push(parsed);
    }
  }
  return { latest: found[0], previous: found[1] };
}

/** リセット時の GR、SP、FR（CPU 仕様 5.7 節）。通し番号 1 の行の「更新」欄はこれと比べる。 */
const RESET = { gr: [0, 0, 0, 0, 0, 0, 0, 0], sp: 0xe000, fr: 0 } as const;

function hex4(value: number): string {
  return value.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * 命令の行の「更新」欄（docs/design/frontend.md 3.5 節、4.4 節）。1 つ前の命令の行と比べて、変わった GR、SP、FR を
 * 「GR1 ← 0005」「SP ← DFFF」「FR ← 01」の形で並べる。PR は命令ごとに変わるので並べない。
 * 前の行がなければ、通し番号 1 の行はリセット時の値と比べ、それ以外は undefined（比べられない）を返す。
 */
export function instructionUpdates(previous: InstructionLine | undefined, line: InstructionLine): string[] | undefined {
  const before = previous ?? (line.n === 1 ? RESET : undefined);
  if (before === undefined) {
    return undefined;
  }
  const updates: string[] = [];
  line.gr.forEach((value, i) => {
    if (value !== before.gr[i]) {
      updates.push(`GR${i} ← ${hex4(value)}`);
    }
  });
  if (line.sp !== before.sp) {
    updates.push(`SP ← ${hex4(line.sp)}`);
  }
  if (line.fr !== before.fr) {
    updates.push(`FR ← ${line.fr.toString(16).toUpperCase().padStart(2, "0")}`);
  }
  return updates;
}
