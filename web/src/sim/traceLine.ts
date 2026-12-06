// トレースの行の種類の軽い判定（docs/design/detail/frontend.md 3.6 節、シミュレータ仕様 2 章）。React に依存しない。
// 行の頭だけを見るので、「最大」の速さでも毎行呼べる。形の誤りまでは確かめない。

/** 行の種類。命令の行（`#…`）、停止の行（`HALT …`）、トラップの行（`TRAP …`）。 */
export type TraceLineKind = "inst" | "halt" | "trap";

/** SVC のベクタ（CPU 仕様 2.4 節）。完了型で、命令の行の後に同じステップでこのベクタのトラップの行が来る。 */
export const SVC_VECTOR = 4;

const TRAP_PREFIX = "TRAP V=";

/** 行の頭から種類を決める。どの頭でもなければ undefined。 */
export function traceLineKind(line: string): TraceLineKind | undefined {
  if (line.startsWith("#")) {
    return "inst";
  }
  if (line.startsWith("TRAP ")) {
    return "trap";
  }
  if (line.startsWith("HALT ")) {
    return "halt";
  }
  return undefined;
}

/** トラップの行のベクタ番号を、行の頭だけから読む。トラップの行でないか、16 進 2 桁の大文字で読めなければ undefined。 */
export function trapVector(line: string): number | undefined {
  if (!line.startsWith(TRAP_PREFIX)) {
    return undefined;
  }
  const digits = line.slice(TRAP_PREFIX.length, TRAP_PREFIX.length + 2);
  return /^[0-9A-F]{2}$/.test(digits) ? parseInt(digits, 16) : undefined;
}
