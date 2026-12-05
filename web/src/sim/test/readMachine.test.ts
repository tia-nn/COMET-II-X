// Machine の getter から素の値を読む（web/src/sim/readMachine.ts のドキュメントコメント）。
import { describe, expect, it } from "vitest";
import { type MachineGetters, readMachineState, readRegisters } from "#/sim/readMachine";

/** レジスタごとに違う値を返す作り物の getter。 */
const GETTERS: MachineGetters = {
  getHaltReason: () => 1,
  isWaiting: () => true,
  getIrqRequests: () => 0x0100,
  getExitCode: () => 42,
  getInstructionCount: () => 1234,
  getPR: () => 0x0010,
  getGR: (i) => 0x1000 + i,
  getSP: () => 0xdffe,
  getFR: () => 0x15,
  getVTB: () => 0x0040,
  getKSP: () => 0xd000,
  getDSP: () => 0xc000,
};

const GR = [0x1000, 0x1001, 0x1002, 0x1003, 0x1004, 0x1005, 0x1006, 0x1007];

describe("readMachineState", () => {
  it("getter の値を、それぞれの欄に入れる", () => {
    expect(readMachineState(GETTERS)).toEqual({
      haltReason: 1,
      waiting: true,
      irqRequests: 0x0100,
      exitCode: 42,
      instructionCount: 1234,
      pr: 0x0010,
      gr: GR,
      sp: 0xdffe,
      fr: 0x15,
      vtb: 0x0040,
      ksp: 0xd000,
      dsp: 0xc000,
    });
  });
});

describe("readRegisters", () => {
  it("比べて強調するレジスタ（GR、SP、FR、VTB、KSP、DSP）だけを読む", () => {
    expect(readRegisters(GETTERS)).toEqual({ gr: GR, sp: 0xdffe, fr: 0x15, vtb: 0x0040, ksp: 0xd000, dsp: 0xc000 });
  });
});
