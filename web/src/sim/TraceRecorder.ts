// トレースの記録（docs/design/detail/frontend.md 3.6 節、3.8 節）。React に依存しない。
// コアのトレースのリスナーとして行を受け、リングバッファに文字列のまま入れ、最新のステップの前のレジスタの値を控える。
//
// 前の値の取り方: Machine.run(n) はまとめて実行するので、実行の前には読めない。そこで、命令の行かトラップの行を受けるたびに、
// 控えていた「最新の行の後の値」を「前の値」に移し、今の値を「最新の行の後の値」として控える。
// - 停止の行は飛ばす（停止はステップの結果ではないため）。
// - 完了型（SVC）のトラップの行は、その命令の行と 1 つのステップなので、前の値は命令を実行する前のまま動かさない。
// - ほかのトラップの行（フォールト、割り込み）は、それだけで 1 つのステップになる。

import { TraceBuffer } from "#/sim/TraceBuffer";
import { SVC_VECTOR, traceLineKind, trapVector } from "#/sim/traceLine";
import type { RegisterSnapshot, TraceView } from "#/sim/types";

export class TraceRecorder {
  private readonly buffer: TraceBuffer;
  private registersAtLatest: RegisterSnapshot | undefined;
  private registersBeforeLatest: RegisterSnapshot | undefined;

  /**
   * @param capacity リングバッファの行の数。
   * @param readRegisters 今のレジスタの値を読む。行を受けた時点（その行のステップの後）に呼ぶ。
   */
  constructor(
    capacity: number,
    private readonly readRegisters: () => RegisterSnapshot,
  ) {
    this.buffer = new TraceBuffer(capacity);
  }

  get trace(): TraceView {
    return this.buffer;
  }

  get registersBefore(): RegisterSnapshot | undefined {
    return this.registersBeforeLatest;
  }

  /** コアのトレースのリスナーに渡す。 */
  readonly record = (line: string): void => {
    this.buffer.push(line);
    const kind = traceLineKind(line);
    if (kind !== "inst" && kind !== "trap") {
      return;
    }
    if (kind === "inst" || trapVector(line) !== SVC_VECTOR) {
      this.registersBeforeLatest = this.registersAtLatest;
    }
    this.registersAtLatest = this.readRegisters();
  };

  /** 行と控えを消す（CPU のリセット）。 */
  clear(): void {
    this.buffer.clear();
    this.registersAtLatest = undefined;
    this.registersBeforeLatest = undefined;
  }
}
