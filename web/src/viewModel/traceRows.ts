// トレースの表の行（docs/design/detail/frontend.md 3.6 節、basic/frontend.md 2.6 節）。トレースの行を解析して、表に並べる行を作る。React に依存しない。
// - 表には命令の行とトラップの行を並べ、停止の行（HALT …）と、解析できない行は出さない。
// - 「更新」欄とモードの列は、1 つ前の行（命令の行かトラップの行）と比べて作る。範囲のいちばん上の行は、範囲の外の前の行と比べる。
//   バッファに前の行が残っていなければ、通し番号 1 の行はリセット時の値と比べ、それ以外は空にする（3.6 節）。
//   トラップの行は GR を出さないので、GR はその前の命令の行から引き継ぐ。
// - React の key は、命令の行は通し番号から、トラップの行は直前の命令の行の通し番号と、その後のトラップの数から作る。

import type { TraceView } from "#/sim/types";
import { disassemble } from "#/viewModel/instruction";
import { instructionMode, instructionUpdates, type Mode, nextState, parseTraceLine, stateBefore, trapMode, trapUpdates, vectorName } from "#/viewModel/trace";

/** 表の命令の行。 */
export type TraceInstructionRow = {
  kind: "inst";
  /** React の key。 */
  key: string;
  /** 通し番号。 */
  n: number;
  /** その命令を実行したときのモード。分からなければ undefined で、欄を空にする。 */
  mode: Mode | undefined;
  pr: number;
  iw: readonly number[];
  /** 逆アセンブルした命令。 */
  asm: string;
  /** 「更新」欄（「GR1 ← 0005」など）。比べる前の行がなければ undefined で、欄を空にする。 */
  updates: readonly string[] | undefined;
  fr: number;
  mw: { address: number; value: number } | undefined;
  /** 最新の行か。 */
  latest: boolean;
};

/** 表のトラップの行（段階 2 から）。 */
export type TraceTrapRow = {
  kind: "trap";
  /** React の key。 */
  key: string;
  /** 進入した後のモード。 */
  mode: Mode;
  vector: number;
  /** ベクタ番号の原因（「SVC」など）。 */
  cause: string;
  /** 「更新」欄。比べる前の行がなければ undefined で、欄を空にする。 */
  updates: readonly string[] | undefined;
  fr: number;
  /** トラップフレームに積んだ 4 ワード。積んだ順（番地の大きい方から）。 */
  mw: readonly { address: number; value: number }[];
  /** 最新の行か。 */
  latest: boolean;
};

export type TraceRow = TraceInstructionRow | TraceTrapRow;

/**
 * start 番目から最後までの行から、表の行を作る。最後の行（命令の行かトラップの行）の latest を true にする。
 * start より前の行は、比べる前の状態を決めるのにだけ使う。
 */
export function traceRows(trace: TraceView, start: number): TraceRow[] {
  let previous = stateBefore(trace, start);
  const rows: TraceRow[] = [];
  let lastN: number | undefined;
  let trapsSinceLastN = 0;
  for (let i = start; i < trace.length; i++) {
    const parsed = parseTraceLine(trace.at(i) ?? "");
    if (parsed?.kind === "inst") {
      rows.push({
        ...parsed,
        key: `inst-${parsed.n}`,
        mode: instructionMode(previous, parsed),
        asm: disassemble(parsed.iw),
        updates: instructionUpdates(previous, parsed),
        latest: false,
      });
      lastN = parsed.n;
      trapsSinceLastN = 0;
    } else if (parsed?.kind === "trap") {
      rows.push({
        kind: "trap",
        key: `trap-${lastN ?? "start"}-${trapsSinceLastN}`,
        mode: trapMode(parsed),
        vector: parsed.vector,
        cause: vectorName(parsed.vector),
        updates: trapUpdates(previous, parsed),
        fr: parsed.fr,
        mw: parsed.mw,
        latest: false,
      });
      trapsSinceLastN++;
    } else {
      continue;
    }
    previous = nextState(previous, parsed);
  }
  const last = rows.at(-1);
  if (last !== undefined) {
    last.latest = true;
  }
  return rows;
}
