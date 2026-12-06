// ブレークポイントを見ながら、1 フレームの予算の分だけコアを進める（docs/design/detail/frontend.md 3.2 節、3.5 節）。React に依存しない。
// - ブレークポイントがなければ Machine.run(n) をそのまま呼ぶ。あれば step() を 1 つずつ呼び、実行する前に PR を確かめる。
// - 実行を始めた最初の 1 ステップは、ブレークポイントを見ない（start() で決める）。実行を押して 1 命令も進まずに止まらないようにするため。
//   命令を進めないフレームをまたいでも、最初の 1 ステップを進めるまでは見ない。
// - HLT で待っている間は、PR の命令を実行しないので、ブレークポイントを見ない。
// 例外はそのまま投げる（受け止めるのは SimController）。

import type { Machine } from "#/core/index";
import type { FrameBudget } from "#/sim/RunLoop";

/** advance の結果。続けるか、コアが停止したか、ブレークポイントに着いたか。 */
export type AdvanceResult = "continue" | "halted" | "breakpoint";

/** 1 回の Machine.run(n) か、step() の繰り返しで進めるステップの数の上限。「最大」で時刻を確かめる間隔になる。 */
const CHUNK = 10_000;

export class Stepper {
  /** true の間は、次の 1 ステップでブレークポイントを見ない。 */
  private skipBreakpoint = false;

  constructor(private readonly machine: Pick<Machine, "run" | "step" | "isHalted" | "isWaiting" | "getPR">) {}

  /** 実行を始めるときに呼ぶ。次の 1 ステップはブレークポイントを見ない。 */
  start(): void {
    this.skipBreakpoint = true;
  }

  /** 予算の分だけ進める。 */
  advance(budget: FrameBudget, breakpoints: ReadonlySet<number>): AdvanceResult {
    const m = this.machine;
    const limit = budget.kind === "count" ? budget.count : Infinity;
    const deadline = budget.kind === "deadline" ? budget.deadline : Infinity;
    let done = 0;
    while (done < limit) {
      if (m.isHalted()) {
        return "halted";
      }
      const chunk = Math.min(limit - done, CHUNK);
      if (breakpoints.size === 0) {
        const ran = m.run(chunk);
        if (ran > 0) {
          this.skipBreakpoint = false;
        }
        done += ran;
        if (m.isHalted()) {
          return "halted";
        }
      } else {
        for (let i = 0; i < chunk; i++) {
          if (!this.skipBreakpoint && !m.isWaiting() && breakpoints.has(m.getPR())) {
            return "breakpoint";
          }
          this.skipBreakpoint = false;
          if (!m.step()) {
            return "halted";
          }
          done++;
        }
      }
      if (performance.now() >= deadline) {
        break;
      }
    }
    return "continue";
  }
}
