// story から使う作り物の SimView と SimActions（docs/design/frontend.md 2.1 節、7.2 節）。
// コアを動かさずに、決まった状態を描くためのもの。本筋のコードからは import しない。

import { fn } from "storybook/test";
import type { Sim } from "#/hooks/useSim";
import type { ControlState, LoadError, MachineView, RegisterSnapshot, SimActions, SimView, Speed, TraceView } from "#/sim/SimController";

/** 作り物の SimView に入れる状態。省略したものはリセット直後の値（CPU 仕様 5.7 節）。 */
export type FakeState = {
  controlState?: ControlState;
  haltReason?: 0 | 1 | 2;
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
   * 最新のステップを実行する前のレジスタの値（getRegistersBeforeLatest。frontend.md 3.8 節）。
   * 省略すると undefined（比べるものがなく、何も強調しない）。中で省略したレジスタは、今の値と同じ（変わっていない）にする。
   */
  before?: Partial<RegisterSnapshot>;
};

export function fakeView(state: FakeState = {}): SimView {
  const haltReason = state.haltReason ?? 0;
  const machine: MachineView = {
    isHalted: () => haltReason !== 0,
    getHaltReason: () => haltReason,
    isWaiting: () => state.waiting ?? false,
    getIrqRequests: () => state.irqRequests ?? 0,
    getExitCode: () => state.exitCode ?? 0,
    getPR: () => state.PR ?? 0x0010,
    getGR: (i) => {
      if (!Number.isInteger(i) || i < 0 || i > 7) {
        throw new RangeError(`GR${i} はない`);
      }
      return state.GR?.[i] ?? 0;
    },
    getSP: () => state.SP ?? 0xe000,
    getFR: () => state.FR ?? 0,
    getVTB: () => state.VTB ?? 0,
    getKSP: () => state.KSP ?? 0,
    getDSP: () => state.DSP ?? 0,
    peekMemory: (addr) => state.memory?.get(addr & 0xffff) ?? 0,
    getInstructionCount: () => state.instructionCount ?? 0,
  };
  const lines = state.trace ?? [];
  const trace: TraceView = { length: lines.length, at: (i) => lines[i] };
  const breakpoints = new Set(state.breakpoints ?? []);
  const before = state.before;
  const registersBeforeLatest: RegisterSnapshot | undefined =
    before === undefined
      ? undefined
      : {
          gr: before.gr ?? Array.from({ length: 8 }, (_, i) => machine.getGR(i)),
          sp: before.sp ?? machine.getSP(),
          fr: before.fr ?? machine.getFR(),
          vtb: before.vtb ?? machine.getVTB(),
          ksp: before.ksp ?? machine.getKSP(),
          dsp: before.dsp ?? machine.getDSP(),
        };
  return {
    subscribe: () => () => {},
    getVersion: () => 0,
    machine,
    getControlState: () => state.controlState ?? "paused",
    getSpeed: () => state.speed ?? "10",
    getFileName: () => state.fileName,
    getImageText: () => state.imageText,
    getLoadError: () => state.loadError,
    getBreakpoints: () => breakpoints,
    getTrace: () => trace,
    getRegistersBeforeLatest: () => registersBeforeLatest,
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
