// Machine の getter から、画面に見せる素の値を読む。React に依存しない。

import type { Machine } from "#/core/index";
import type { MachineState, RegisterSnapshot } from "#/sim/types";

/** 読むのに使う Machine の getter。 */
export type MachineGetters = Pick<
  Machine,
  | "getHaltReason"
  | "isWaiting"
  | "getIrqRequests"
  | "getExitCode"
  | "getInstructionCount"
  | "getPR"
  | "getGR"
  | "getSP"
  | "getFR"
  | "getVTB"
  | "getKSP"
  | "getDSP"
>;

function readGR(m: MachineGetters): number[] {
  return [m.getGR(0), m.getGR(1), m.getGR(2), m.getGR(3), m.getGR(4), m.getGR(5), m.getGR(6), m.getGR(7)];
}

/** コアの状態を読む。 */
export function readMachineState(m: MachineGetters): MachineState {
  return {
    haltReason: m.getHaltReason(),
    waiting: m.isWaiting(),
    irqRequests: m.getIrqRequests(),
    exitCode: m.getExitCode(),
    instructionCount: m.getInstructionCount(),
    pr: m.getPR(),
    gr: readGR(m),
    sp: m.getSP(),
    fr: m.getFR(),
    vtb: m.getVTB(),
    ksp: m.getKSP(),
    dsp: m.getDSP(),
  };
}

/** 比べて強調するレジスタだけを読む。トレースの行を受けるたびに呼ぶので、要るものだけにする。 */
export function readRegisters(m: MachineGetters): RegisterSnapshot {
  return { gr: readGR(m), sp: m.getSP(), fr: m.getFR(), vtb: m.getVTB(), ksp: m.getKSP(), dsp: m.getDSP() };
}
