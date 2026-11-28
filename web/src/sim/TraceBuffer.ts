// トレースのリングバッファ（docs/design/frontend.md 3.5 節、4.4 節）。
// コアから受け取った文字列のまま、最新の capacity 行を持つ。解析は表に見えている行だけを描画のときに行う。

/** 画面が読むトレースの行。0 がいちばん古い行。 */
export interface TraceView {
  /** 持っている行の数（capacity 以下）。 */
  readonly length: number;
  /** i 番目（0 がいちばん古い）の行。範囲の外なら undefined。 */
  at(i: number): string | undefined;
}

export class TraceBuffer implements TraceView {
  private readonly lines: string[] = [];
  /** いちばん古い行の位置（いっぱいになってから動く）。 */
  private head = 0;

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError(`capacity は 1 以上の整数: ${capacity}`);
    }
  }

  get length(): number {
    return this.lines.length;
  }

  at(i: number): string | undefined {
    if (!Number.isInteger(i) || i < 0 || i >= this.lines.length) {
      return undefined;
    }
    return this.lines[(this.head + i) % this.lines.length];
  }

  /** 1 行を足す。いっぱいなら、いちばん古い行を捨てる。 */
  push(line: string): void {
    if (this.lines.length < this.capacity) {
      this.lines.push(line);
      return;
    }
    this.lines[this.head] = line;
    this.head = (this.head + 1) % this.capacity;
  }

  clear(): void {
    this.lines.length = 0;
    this.head = 0;
  }
}
