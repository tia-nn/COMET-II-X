// 実行の制御（docs/design/frontend.md 2.1 節、2.3 節、3 章）。React に依存しない。
// Machine、開いたイメージの文字列、ブレークポイント、トレースのリングバッファ、実行の状態を持ち、
// 画面には SimView（読むもの）と SimActions（操作）として見せる。

import { type ImageFormatError, Machine } from "#/core/index";
import { type FrameBudget, RunLoop, type Speed } from "#/sim/RunLoop";
import { TraceBuffer, type TraceView } from "#/sim/TraceBuffer";

export type { Speed } from "#/sim/RunLoop";
export type { TraceView } from "#/sim/TraceBuffer";

/** 制御の状態（3.3 節）。コアの停止（電源オフ、不正命令）とは別に持つ。 */
export type ControlState = "paused" | "running" | "breakpoint";

/** 画面が読む、コアの状態。Machine の getter と peekMemory だけ。 */
export type MachineView = Pick<
  Machine,
  | "isHalted"
  | "getHaltReason"
  | "isWaiting"
  | "getIrqRequests"
  | "getExitCode"
  | "getPR"
  | "getGR"
  | "getSP"
  | "getFR"
  | "getVTB"
  | "getKSP"
  | "getDSP"
  | "peekMemory"
  | "getInstructionCount"
>;

/**
 * 最新のステップを実行する前のレジスタの値（frontend.md 3.8 節）。比べて強調するレジスタだけを入れる。
 * PR は命令ごとに変わり比べないので入れない。メモリも入れない（直前の書き込みはトレースの MW 欄から取る）。
 */
export type RegisterSnapshot = {
  /** GR0〜7。 */
  gr: readonly number[];
  sp: number;
  fr: number;
  vtb: number;
  ksp: number;
  dsp: number;
};

/** 開けなかったファイル（形式の誤り）。 */
export type LoadError = {
  fileName: string;
  /** 1 から数えた誤りの行。 */
  line: number;
  message: string;
};

/** 画面が読むもの（2.1 節）。版の番号が変わったら読み直す。 */
export interface SimView {
  /** 状態が変わったら listener を呼ぶ。戻り値で購読を外す。 */
  subscribe(listener: () => void): () => void;
  /** 状態が変わるたびに 1 増える版の番号。 */
  getVersion(): number;
  readonly machine: MachineView;
  getControlState(): ControlState;
  getSpeed(): Speed;
  /** 開いているファイルの名前。まだ開いていなければ undefined。 */
  getFileName(): string | undefined;
  /** 開いているイメージの文字列。まだ開いていなければ undefined。 */
  getImageText(): string | undefined;
  /** 直前に開けなかったファイル。次に開けたら消える。 */
  getLoadError(): LoadError | undefined;
  /** ブレークポイントの番地。 */
  getBreakpoints(): ReadonlySet<number>;
  getTrace(): TraceView;
  /**
   * 最新のステップ（トレースの最新の命令の行かトラップの行）を実行する直前のレジスタの値（3.8 節）。
   * 実行中も、最後の 1 命令（かトラップ）の前の値。停止の行は飛ばす。
   * 完了型（SVC）は命令の行とトラップの行で 1 つのステップとし、命令を実行する前の値と進入の後の値を比べる。
   * CPU のリセットの後、命令の行かトラップの行をまだ 2 つ受けていなければ undefined（パネルは強調しない）。
   */
  getRegistersBeforeLatest(): RegisterSnapshot | undefined;
}

/** 画面からの操作（2.1 節）。 */
export interface SimActions {
  /** イメージを開く。形式の誤りなら、ほかの状態を変えずに getLoadError() に残す。 */
  open(fileName: string, text: string): void;
  /** メモリの読み直しの後に CPU のリセットを行う（3.4 節）。 */
  reset(): void;
  /** 1 命令を実行する。ブレークポイントは見ない。状態は一時停止中にする。 */
  step(): void;
  run(): void;
  pause(): void;
  setSpeed(speed: Speed): void;
  /** 番地のブレークポイントを置くか外す。 */
  toggleBreakpoint(address: number): void;
}

/** トレースのリングバッファの行の数（3.6 節）。 */
const TRACE_CAPACITY = 10_000;
/** 1 回の run() か、ブレークポイントを見ながらの step() の繰り返しで進める命令の数の上限。 */
const CHUNK = 10_000;
/** SVC（ベクタ 4。CPU 仕様 2.4 節）のトラップの行の頭。完了型で、命令の行の後に同じステップでこの行が来る。 */
const SVC_TRAP = "TRAP V=04 ";
/** 速さの初期値。 */
const INITIAL_SPEED: Speed = "10";

function isImageFormatError(e: unknown): e is ImageFormatError {
  return e instanceof Error && typeof (e as { line?: unknown }).line === "number";
}

/** step() や run() が投げた想定外の例外を知らせる関数（3.2 節）。 */
export type RunErrorHandler = (error: unknown) => void;

export class SimController implements SimView, SimActions {
  readonly machine = new Machine();
  private readonly loop = new RunLoop((budget) => this.runFrame(budget), INITIAL_SPEED);
  private readonly trace = new TraceBuffer(TRACE_CAPACITY);
  private readonly listeners = new Set<() => void>();
  private version = 0;
  private controlState: ControlState = "paused";
  private fileName: string | undefined;
  private imageText: string | undefined;
  private loadError: LoadError | undefined;
  private breakpoints: ReadonlySet<number> = new Set();
  /** 実行を始めた最初の 1 命令はブレークポイントを見ない（3.5 節）。 */
  private skipBreakpoint = false;
  private active = false;
  /** 最新の命令の行かトラップの行を出した時点と、その 1 つ前の行を出した時点のレジスタの値（3.8 節）。 */
  private registersAtLatest: RegisterSnapshot | undefined;
  private registersBeforeLatest: RegisterSnapshot | undefined;

  /** @param onRunError 実行中の例外を知らせる。画面では alert を出す。省略すると console.error に出すだけ。 */
  constructor(private readonly onRunError: RunErrorHandler = (e) => console.error(e)) {
    this.activate();
  }

  /**
   * トレースのリスナーを付け、ループを動かせる状態にする。作ったときにも呼ばれる。
   * dispose() の後にマウントし直されたとき（React の StrictMode）に呼ぶ。
   */
  activate(): void {
    if (this.active) {
      return;
    }
    this.active = true;
    this.machine.setTraceListener((line) => {
      this.trace.push(line);
      this.recordRegisters(line);
    });
  }

  /** ループを止めてトレースのリスナーを外す（2.3 節）。App のアンマウントで呼ぶ。 */
  dispose(): void {
    if (!this.active) {
      return;
    }
    this.active = false;
    this.machine.setTraceListener(null);
    this.stopLoop();
    this.notify();
  }

  // ---- SimView ----

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getVersion = (): number => this.version;

  getControlState(): ControlState {
    return this.controlState;
  }

  getSpeed(): Speed {
    return this.loop.speed;
  }

  getFileName(): string | undefined {
    return this.fileName;
  }

  getImageText(): string | undefined {
    return this.imageText;
  }

  getLoadError(): LoadError | undefined {
    return this.loadError;
  }

  getBreakpoints(): ReadonlySet<number> {
    return this.breakpoints;
  }

  getTrace(): TraceView {
    return this.trace;
  }

  getRegistersBeforeLatest(): RegisterSnapshot | undefined {
    return this.registersBeforeLatest;
  }

  // ---- SimActions ----

  open(fileName: string, text: string): void {
    // 形式の誤りなら loadImage はメモリを変えずに投げるので、ほかの状態もまだ変えない
    try {
      this.machine.loadImage(text);
    } catch (e) {
      if (!isImageFormatError(e)) {
        throw e;
      }
      this.loadError = { fileName, line: e.line, message: e.message };
      this.notify();
      return;
    }
    this.stopLoop();
    this.fileName = fileName;
    this.imageText = text;
    this.loadError = undefined;
    this.breakpoints = new Set();
    this.resetCpu();
    this.notify();
  }

  reset(): void {
    this.stopLoop();
    this.reloadMemory();
    this.resetCpu();
    this.notify();
  }

  step(): void {
    this.stopLoop();
    try {
      this.machine.step();
    } catch (e) {
      this.fail(e);
    }
    this.notify();
  }

  run(): void {
    if (!this.active || this.controlState === "running" || this.machine.isHalted()) {
      return;
    }
    this.controlState = "running";
    this.skipBreakpoint = true;
    this.loop.start();
    this.notify();
  }

  /** ループを止め、状態を一時停止中にする。ブレークポイントで止まっているときも一時停止中にする。 */
  pause(): void {
    if (this.controlState === "paused") {
      return;
    }
    this.stopLoop();
    this.notify();
  }

  setSpeed(speed: Speed): void {
    this.loop.speed = speed;
    this.notify();
  }

  toggleBreakpoint(address: number): void {
    const addr = address & 0xffff;
    const next = new Set(this.breakpoints);
    if (!next.delete(addr)) {
      next.add(addr);
    }
    this.breakpoints = next;
    this.notify();
  }

  // ---- 中の作り ----

  /** ループを止めて、状態を一時停止中にする。 */
  private stopLoop(): void {
    this.loop.stop();
    this.controlState = "paused";
  }

  /** CPU のリセット（3.4 節）。トレースも消す。 */
  private resetCpu(): void {
    this.machine.reset();
    this.trace.clear();
    this.registersAtLatest = undefined;
    this.registersBeforeLatest = undefined;
  }

  /**
   * 命令の行かトラップの行を受けたら、控えていた「最新の行の後の値」を「前の値」に移し、今の値を控える（3.8 節）。
   * run(n) はまとめて実行するので、実行の前には読めないため。停止の行は飛ばす。
   * 完了型（SVC）のトラップの行は、その命令の行と 1 つのステップなので、前の値は命令を実行する前のまま動かさない。
   * ほかのトラップの行（フォールト、割り込み）は、それだけで 1 つのステップになる（割り込みはステップの頭で判定する。simulator.md 3.5 節）。
   */
  private recordRegisters(line: string): void {
    if (!line.startsWith("#") && !line.startsWith("TRAP ")) {
      return;
    }
    if (!line.startsWith(SVC_TRAP)) {
      this.registersBeforeLatest = this.registersAtLatest;
    }
    this.registersAtLatest = this.readRegisters();
  }

  private readRegisters(): RegisterSnapshot {
    const m = this.machine;
    return {
      gr: [m.getGR(0), m.getGR(1), m.getGR(2), m.getGR(3), m.getGR(4), m.getGR(5), m.getGR(6), m.getGR(7)],
      sp: m.getSP(),
      fr: m.getFR(),
      vtb: m.getVTB(),
      ksp: m.getKSP(),
      dsp: m.getDSP(),
    };
  }

  /** メモリの読み直し（3.4 節）。開いていなければ何もしない。 */
  private reloadMemory(): void {
    if (this.imageText !== undefined) {
      this.machine.loadImage(this.imageText);
    }
  }

  /** 想定外の例外。ループを止めて一時停止中にし、知らせる。 */
  private fail(e: unknown): void {
    this.stopLoop();
    this.onRunError(e);
  }

  private notify(): void {
    this.version++;
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** 1 フレーム分を実行する。続けるなら true。版は 1 フレームに 1 回だけ上げる。 */
  private runFrame(budget: FrameBudget): boolean {
    let keepGoing: boolean;
    try {
      keepGoing = this.advance(budget);
    } catch (e) {
      this.fail(e);
      keepGoing = false;
    }
    if (!keepGoing && this.controlState === "running") {
      this.controlState = "paused";
    }
    this.notify();
    return keepGoing;
  }

  /** 予算の分だけ進める。止まったら（コアの停止、ブレークポイント）false。 */
  private advance(budget: FrameBudget): boolean {
    const limit = budget.kind === "count" ? budget.count : Infinity;
    const deadline = budget.kind === "deadline" ? budget.deadline : Infinity;
    let done = 0;
    while (done < limit) {
      if (this.machine.isHalted()) {
        return false;
      }
      const chunk = Math.min(limit - done, CHUNK);
      if (this.breakpoints.size === 0) {
        const ran = this.machine.run(chunk);
        if (ran > 0) {
          this.skipBreakpoint = false;
        }
        done += ran;
        if (this.machine.isHalted()) {
          return false;
        }
      } else {
        for (let i = 0; i < chunk; i++) {
          // HLT で待っている間は、PR の命令を実行しないので見ない（3.5 節）
          if (!this.skipBreakpoint && !this.machine.isWaiting() && this.breakpoints.has(this.machine.getPR())) {
            this.controlState = "breakpoint";
            return false;
          }
          this.skipBreakpoint = false;
          if (!this.machine.step()) {
            return false;
          }
          done++;
        }
      }
      if (performance.now() >= deadline) {
        break;
      }
    }
    return true;
  }
}
