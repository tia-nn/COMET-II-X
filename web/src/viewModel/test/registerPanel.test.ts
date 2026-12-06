// レジスタのパネルの値と強調（docs/design/detail/frontend.md 3.8 節、basic/frontend.md 2.2 節、web/src/viewModel/registerPanel.ts のドキュメントコメント）。
// focused のレジスタの行だけをメインカラーにする。変わった値は、最新のステップの前の値と比べる。前の値がなければ何も強調しない。PR は比べない。

import { describe, expect, it } from "vitest";
import { fakeView } from "#/stories/fakeSim";
import { registerPanelViewModel } from "#/viewModel/registerPanel";

const GR = [0x0000, 0x1111, 0x2222, 0x3333, 0x4444, 0x5555, 0x6666, 0x7777];

describe("registerPanelViewModel", () => {
  it("今の値を並べる。GR は GR0〜GR7 の名前で 8 つ", () => {
    const vm = registerPanelViewModel(fakeView({ PR: 0x0012, SP: 0xcffe, GR, FR: 0x05, VTB: 0x0100, KSP: 0xd000, DSP: 0xc000 }), undefined);
    expect(vm.pr).toMatchObject({ name: "PR", value: 0x0012 });
    expect(vm.sp).toMatchObject({ name: "SP", value: 0xcffe });
    expect(vm.gr.map((r) => r.name)).toEqual(["GR0", "GR1", "GR2", "GR3", "GR4", "GR5", "GR6", "GR7"]);
    expect(vm.gr.map((r) => r.value)).toEqual(GR);
    expect(vm.fr.value).toBe(0x05);
    expect(vm.control.map((r) => [r.name, r.value])).toEqual([
      ["VTB", 0x0100],
      ["KSP", 0xd000],
      ["DSP", 0xc000],
    ]);
  });

  it("前の値がなければ、何も強調しない", () => {
    const vm = registerPanelViewModel(fakeView({ GR, SP: 0x1234, FR: 0x07 }), undefined);
    expect([vm.pr, vm.sp, ...vm.gr, ...vm.control].some((r) => r.changed)).toBe(false);
    expect(vm.fr.changedBits).toBe(0);
  });

  it("前の値と違うレジスタだけを強調する", () => {
    const before = { gr: GR.map((v, i) => (i === 3 ? 0x0000 : v)), sp: 0xe000, fr: 0b010, ksp: 0x0001 };
    const vm = registerPanelViewModel(fakeView({ GR, SP: 0xdfff, FR: 0b001, KSP: 0x0002, before }), undefined);
    expect(vm.sp.changed).toBe(true);
    expect(vm.gr.map((r) => r.changed)).toEqual([false, false, false, true, false, false, false, false]);
    expect(vm.fr.changedBits).toBe(0b011);
    expect(vm.control.map((r) => r.changed)).toEqual([false, true, false]);
  });

  it("PR は比べない", () => {
    const vm = registerPanelViewModel(fakeView({ PR: 0x0020, before: {} }), undefined);
    expect(vm.pr.changed).toBe(false);
  });

  it("前の値と同じなら強調しない", () => {
    const vm = registerPanelViewModel(fakeView({ GR, SP: 0xe000, FR: 0b100, before: {} }), undefined);
    expect([vm.sp, ...vm.gr, ...vm.control].some((r) => r.changed)).toBe(false);
    expect(vm.fr.changedBits).toBe(0);
  });

  it("focused のレジスタの行だけをメインカラーにする", () => {
    const none = registerPanelViewModel(fakeView(), undefined);
    expect([none.pr.focused, none.sp.focused]).toEqual([false, false]);
    const pr = registerPanelViewModel(fakeView(), "PR");
    expect([pr.pr.focused, pr.sp.focused]).toEqual([true, false]);
    const sp = registerPanelViewModel(fakeView(), "SP");
    expect([sp.pr.focused, sp.sp.focused]).toEqual([false, true]);
    expect(sp.gr.some((r) => r.focused)).toBe(false);
  });
});
