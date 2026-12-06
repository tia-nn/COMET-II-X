// 実行の制御（docs/design/detail/frontend.md 3 章）。React に依存しない。
// 画面には SimView（読むもの）と SimActions（操作）として見せる。型は sim/types.ts。
// 中の部品:
// - RunLoop: requestAnimationFrame のループと、1 フレームの予算（時間の計算）
// - Stepper: ブレークポイントを見ながら、予算の分だけコアを進める
// - TraceRecorder: トレースのリングバッファと、最新のステップの前のレジスタの値
// ここに残すのは、開いたイメージ、ブレークポイント、制御の状態、購読と版の番号、例外の知らせ。

import { type ImageFormatError, Machine } from "#/core/index";
import { type FrameBudget, RunLoop } from "#/sim/RunLoop";
import { readMachineState, readRegisters } from "#/sim/readMachine";
import { Stepper } from "#/sim/Stepper";
import { TraceRecorder } from "#/sim/TraceRecorder";
import type { ControlState, LoadError, MachineState, RegisterSnapshot, RunErrorListener, SimActions, SimView, Speed, TraceView } from "#/sim/types";

/** トレースのリングバッファの行の数。 */
const TRACE_CAPACITY = 10_000;
/** 速さの初期値。 */
const INITIAL_SPEED: Speed = 5;

function isImageFormatError(e: unknown): e is ImageFormatError {
  return e instanceof Error && typeof (e as { line?: unknown }).line === "number";
}

export class SimController implements SimView, SimActions {
  private readonly machine = new Machine();
  private readonly loop = new RunLoop((budget) => this.runFrame(budget), INITIAL_SPEED);
  private readonly stepper = new Stepper(this.machine);
  private readonly recorder = new TraceRecorder(TRACE_CAPACITY, () => readRegisters(this.machine));
  private readonly listeners = new Set<() => void>();
  private readonly errorListeners = new Set<RunErrorListener>();
  private version = 0;
  /** getMachine() で返す値と、それを読んだときの版。版が変わったら読み直す。 */
  private machineCache: { version: number; state: MachineState } | undefined;
  private controlState: ControlState = "paused";
  private fileName: string | undefined;
  private imageText: string | undefined;
  private loadError: LoadError | undefined;
  private breakpoints: ReadonlySet<number> = new Set();
  private active = false;

  constructor() {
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
    this.machine.setTraceListener(this.recorder.record);
  }

  /** ループを止めてトレースのリスナーを外す。App のアンマウントで呼ぶ。 */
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

  getMachine(): MachineState {
    if (this.machineCache?.version !== this.version) {
      this.machineCache = { version: this.version, state: readMachineState(this.machine) };
    }
    return this.machineCache.state;
  }

  peekMemory(address: number): number {
    return this.machine.peekMemory(address);
  }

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
    return this.recorder.trace;
  }

  getRegistersBeforeLatest(): RegisterSnapshot | undefined {
    return this.recorder.registersBefore;
  }

  onRunError(listener: RunErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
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
    if (this.imageText !== undefined) {
      this.machine.loadImage(this.imageText);
    }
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
    this.stepper.start();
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

  /** CPU のリセット。トレースと前の値の控えも消す（通し番号がリセットから数え直しになるため）。 */
  private resetCpu(): void {
    this.machine.reset();
    this.recorder.clear();
  }

  /** 想定外の例外。ループを止めて一時停止中にし、購読している関数に知らせる。 */
  private fail(e: unknown): void {
    this.stopLoop();
    for (const listener of this.errorListeners) {
      listener(e);
    }
  }

  private notify(): void {
    this.version++;
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** 1 フレーム分を実行する。続けるなら true。版は 1 フレームに 1 回だけ上げる。 */
  private runFrame(budget: FrameBudget): boolean {
    let keepGoing = false;
    try {
      const result = this.stepper.advance(budget, this.breakpoints);
      if (result === "continue") {
        keepGoing = true;
      } else {
        this.controlState = result === "breakpoint" ? "breakpoint" : "paused";
      }
    } catch (e) {
      this.fail(e);
    }
    this.notify();
    return keepGoing;
  }
}
