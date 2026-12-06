// story から使う作り物の SimView と SimActions。
// コアを動かさずに、決まった状態を描くためのもの。本筋のコードからは import しない。

import { fn } from "storybook/test";
import type { Sim } from "#/hooks/useSim";
import type { ControlState, HaltReason, LoadError, MachineState, RegisterSnapshot, SimActions, SimView, Speed, TraceView } from "#/sim/types";

/** 作り物の SimView に入れる状態。省略したものはリセット直後の値（CPU 仕様 5.7 節）。 */
export type FakeState = {
  controlState?: ControlState;
  haltReason?: HaltReason;
  /** HLT で割り込みを待っているか（段階 3）。 */
  waiting?: boolean;
  /** 割り込みの要求（ビット n がベクタ n。段階 3）。 */
  irqRequests?: number;
  exitCode?: number;
  PR?: number;
  GR?: readonly number[];
  SP?: number;
  FR?: number;
  VTB?: number;
  KSP?: number;
  DSP?: number;
  /** 番地から値。書いていない番地は 0。 */
  memory?: ReadonlyMap<number, number>;
  instructionCount?: number;
  speed?: Speed;
  fileName?: string;
  imageText?: string;
  loadError?: LoadError;
  breakpoints?: readonly number[];
  trace?: readonly string[];
  /**
   * 最新のステップを実行する前のレジスタの値（getRegistersBeforeLatest。detail/frontend.md 3.8 節）。
   * 省略すると undefined（比べるものがなく、何も強調しない）。中で省略したレジスタは、今の値と同じ（変わっていない）にする。
   */
  before?: Partial<RegisterSnapshot>;
};

export function fakeView(state: FakeState = {}): SimView {
  const machine: MachineState = {
    haltReason: state.haltReason ?? 0,
    waiting: state.waiting ?? false,
    irqRequests: state.irqRequests ?? 0,
    exitCode: state.exitCode ?? 0,
    instructionCount: state.instructionCount ?? 0,
    pr: state.PR ?? 0x0010,
    gr: Array.from({ length: 8 }, (_, i) => state.GR?.[i] ?? 0),
    sp: state.SP ?? 0xe000,
    fr: state.FR ?? 0,
    vtb: state.VTB ?? 0,
    ksp: state.KSP ?? 0,
    dsp: state.DSP ?? 0,
  };
  const lines = state.trace ?? [];
  const trace: TraceView = { length: lines.length, at: (i) => lines[i] };
  const breakpoints = new Set(state.breakpoints ?? []);
  const before = state.before;
  const registersBeforeLatest: RegisterSnapshot | undefined =
    before === undefined
      ? undefined
      : {
          gr: before.gr ?? machine.gr,
          sp: before.sp ?? machine.sp,
          fr: before.fr ?? machine.fr,
          vtb: before.vtb ?? machine.vtb,
          ksp: before.ksp ?? machine.ksp,
          dsp: before.dsp ?? machine.dsp,
        };
  return {
    subscribe: () => () => {},
    getVersion: () => 0,
    getMachine: () => machine,
    peekMemory: (address) => state.memory?.get(address & 0xffff) ?? 0,
    getControlState: () => state.controlState ?? "paused",
    getSpeed: () => state.speed ?? 5,
    getFileName: () => state.fileName,
    getImageText: () => state.imageText,
    getLoadError: () => state.loadError,
    getBreakpoints: () => breakpoints,
    getTrace: () => trace,
    getRegistersBeforeLatest: () => registersBeforeLatest,
    // 作り物は例外を起こさないので、購読しても呼ばない
    onRunError: () => () => {},
  };
}

/** 何もせず、Storybook の actions に記録するだけの SimActions。 */
export function fakeActions(): SimActions {
  return {
    open: fn().mockName("open"),
    reset: fn().mockName("reset"),
    step: fn().mockName("step"),
    run: fn().mockName("run"),
    pause: fn().mockName("pause"),
    setSpeed: fn().mockName("setSpeed"),
    toggleBreakpoint: fn().mockName("toggleBreakpoint"),
  };
}

export function fakeSim(state: FakeState = {}): Sim {
  return { view: fakeView(state), actions: fakeActions() };
}
