// 実行のループ（docs/design/frontend.md 3.2 節）。requestAnimationFrame で 1 フレームごとに進める。
// ここは時間の計算だけを受け持ち、命令の実行は渡された関数に任せる。

/** 速さ。命令/秒か、最大。 */
export type Speed = "10" | "1000" | "max";

/** 1 フレームで実行する量。count は命令の数、deadline は performance.now() の時刻。 */
export type FrameBudget = { kind: "count"; count: number } | { kind: "deadline"; deadline: number };

/** 1 フレーム分を実行する関数。続けるなら true、止めるなら false を返す。 */
export type FrameRunner = (budget: FrameBudget) => boolean;

/** 経過時間の上限。タブを隠して戻ったときに、溜まった分をまとめて実行しないため。 */
const MAX_ELAPSED_MS = 100;
/** 「最大」で 1 フレームに使う時間。 */
const MAX_SPEED_FRAME_MS = 8;

export class RunLoop {
  private handle: number | null = null;
  /** 前のフレームの時刻。null なら、次のフレームは時刻を覚えるだけ。 */
  private lastTime: number | null = null;
  /** 持ち越しの値（まだ実行していない命令の数の端数）。 */
  private carry = 0;
  private currentSpeed: Speed;
  /** runner を呼んでいる間 true。 */
  private inFrame = false;
  /** runner の中で stop() が呼ばれたら true。 */
  private stopRequested = false;

  constructor(
    private readonly runner: FrameRunner,
    speed: Speed,
  ) {
    this.currentSpeed = speed;
  }

  get running(): boolean {
    return this.handle !== null || this.inFrame;
  }

  get speed(): Speed {
    return this.currentSpeed;
  }

  /** 速さを変える。実行中でもその場で変わる。持ち越しの値と時刻は戻す。 */
  set speed(speed: Speed) {
    this.currentSpeed = speed;
    this.resetTiming();
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.resetTiming();
    this.handle = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (this.inFrame) {
      this.stopRequested = true;
    }
    if (this.handle !== null) {
      cancelAnimationFrame(this.handle);
      this.handle = null;
    }
    this.resetTiming();
  }

  private resetTiming(): void {
    this.carry = 0;
    this.lastTime = null;
  }

  private readonly tick = (now: number): void => {
    this.handle = null;
    const budget = this.budgetFor(now);
    let keepGoing = true;
    this.inFrame = true;
    this.stopRequested = false;
    try {
      if (budget !== null) {
        keepGoing = this.runner(budget);
      }
    } finally {
      this.inFrame = false;
    }
    if (keepGoing && !this.stopRequested) {
      this.handle = requestAnimationFrame(this.tick);
    } else {
      this.resetTiming();
    }
  };

  /** このフレームで実行する量。最初のフレームは時刻を覚えるだけで null。 */
  private budgetFor(now: number): FrameBudget | null {
    const last = this.lastTime;
    this.lastTime = now;
    if (last === null) {
      return null;
    }
    if (this.currentSpeed === "max") {
      return { kind: "deadline", deadline: performance.now() + MAX_SPEED_FRAME_MS };
    }
    const elapsed = Math.min(Math.max(now - last, 0), MAX_ELAPSED_MS);
    this.carry += (elapsed * Number(this.currentSpeed)) / 1000;
    const count = Math.floor(this.carry);
    this.carry -= count;
    return { kind: "count", count };
  }
}
