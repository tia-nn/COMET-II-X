// ヘッダーの実行の操作と状態表示（docs/design/detail/frontend.md 2.4 節、3.3 節、basic/frontend.md 2.1 節）。React に依存しない。
// - 状態表示は、コアの停止、割り込み待ち、制御の状態の順に見る。
// - ステップは、コアが停止したら押せない。実行は、コアが停止したときと実行中は押せない。一時停止は、実行中だけ押せる。

import type { Status } from "#/components/header/StatusPill";
import type { SimView, Speed } from "#/sim/types";

export type RunControlsViewModel = {
  speed: Speed;
  stepDisabled: boolean;
  runDisabled: boolean;
  pauseDisabled: boolean;
  status: Status;
  instructionCount: number;
};

export function runControlsViewModel(view: SimView): RunControlsViewModel {
  const machine = view.getMachine();
  const halted = machine.haltReason !== 0;
  const running = view.getControlState() === "running";
  return {
    speed: view.getSpeed(),
    stepDisabled: halted,
    runDisabled: halted || running,
    pauseDisabled: !running,
    status: statusOf(view),
    instructionCount: machine.instructionCount,
  };
}

function statusOf(view: SimView): Status {
  const machine = view.getMachine();
  switch (machine.haltReason) {
    case 1:
      return { kind: "powerOff", exitCode: machine.exitCode };
    case 2:
      return { kind: "deadlock" };
    default:
      return machine.waiting ? { kind: "waiting" } : { kind: view.getControlState() };
  }
}
