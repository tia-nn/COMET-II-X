// メモリのパネルの値と強調（docs/design/detail/frontend.md 3.7 節、basic/frontend.md 2.3 節、web/src/viewModel/memoryPanel.ts のドキュメントコメント）。
// ワードごとの強調の決まりそのものは memoryMarks.test.ts で確かめるので、ここではつなぎ方を確かめる。

import { describe, expect, it } from "vitest";
import { fakeView } from "#/stories/fakeSim";
import { DUMP_COLUMNS, memoryPanelViewModel, STACK_WORDS } from "#/viewModel/memoryPanel";

const GR = "0000,0000,0000,0000,0000,0000,0000,0000";
/** 命令の行。MW に書いた番地と値を並べる。 */
const inst = (n: number, mw: string) => `#${n} PR=0010 IW=1400 GR=${GR} SP=E000 FR=00 MW=${mw}`;

describe("memoryPanelViewModel", () => {
  it("描く行（first から last の手前まで）だけを、8 ワードずつ作る", () => {
    const memory = new Map([
      [0x0010, 0xaaaa],
      [0x001f, 0xbbbb],
    ]);
    const vm = memoryPanelViewModel(fakeView({ memory }), { first: 2, last: 4, focused: undefined });
    expect(vm.rows.map((r) => r.base)).toEqual([0x0010, 0x0018]);
    expect(vm.rows.every((r) => r.words.length === DUMP_COLUMNS)).toBe(true);
    expect(vm.rows[0]?.words.map((w) => w.address)).toEqual([0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17]);
    expect(vm.rows[0]?.words[0]?.value).toBe(0xaaaa);
    expect(vm.rows[1]?.words[7]?.value).toBe(0xbbbb);
  });

  it("first と last が同じなら、行を作らない", () => {
    expect(memoryPanelViewModel(fakeView(), { first: 5, last: 5, focused: undefined }).rows).toEqual([]);
  });

  it("ワードに強調を付ける（PR の命令、追っているレジスタ、直前の書き込み）", () => {
    // PR=0010 の命令は LAD（2 ワード）
    const memory = new Map([[0x0010, 0x1210]]);
    const vm = memoryPanelViewModel(fakeView({ PR: 0x0010, memory, trace: [inst(1, "0013:0001")] }), { first: 2, last: 3, focused: "PR" });
    const words = vm.rows[0]?.words ?? [];
    expect(words[0]).toMatchObject({ address: 0x10, register: true, focused: true, label: "PR" });
    expect(words[1]).toMatchObject({ address: 0x11, register: true, focused: true });
    expect(words[1]?.label).toBeUndefined();
    expect(words[2]).toMatchObject({ register: false, written: false });
    expect(words[3]).toMatchObject({ address: 0x13, written: true });
  });

  it("スタックは SP から 8 ワードで、FFFF の次は 0000 に回り込む", () => {
    const memory = new Map([
      [0xfffe, 0x0001],
      [0x0000, 0x0003],
    ]);
    const vm = memoryPanelViewModel(fakeView({ SP: 0xfffe, memory, trace: [inst(1, "FFFF:0002")] }), { first: 0, last: 0, focused: undefined });
    expect(vm.stack).toHaveLength(STACK_WORDS);
    expect(vm.stack.map((w) => w.address)).toEqual([0xfffe, 0xffff, 0x0000, 0x0001, 0x0002, 0x0003, 0x0004, 0x0005]);
    expect(vm.stack.map((w) => w.offset)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(vm.stack[0]?.value).toBe(0x0001);
    expect(vm.stack[2]?.value).toBe(0x0003);
    expect(vm.stack.map((w) => w.written)).toEqual([false, true, false, false, false, false, false, false]);
  });

  it("装置レジスタはタイマー（FF00）と電源（FF01）の値と、直前に書いたか", () => {
    const memory = new Map([
      [0xff00, 0x0064],
      [0xff01, 0x0000],
    ]);
    const vm = memoryPanelViewModel(fakeView({ memory, trace: [inst(1, "FF00:0064")] }), { first: 0, last: 0, focused: undefined });
    expect(vm.devices).toMatchObject([
      { address: 0xff00, value: 0x0064, written: true },
      { address: 0xff01, value: 0x0000, written: false },
    ]);
  });

  it("割り込みの要求は、出ているものをベクタの順に並べる", () => {
    const irqRequests = (1 << 8) | (1 << 12);
    const vm = memoryPanelViewModel(fakeView({ irqRequests }), { first: 0, last: 0, focused: undefined });
    expect(vm.interrupts).toEqual([
      { vector: 8, name: "タイマー", requested: true },
      { vector: 12, name: "外部割り込み", requested: true },
    ]);
  });

  it("最新のステップで受け付けた割り込みは、下りていても requested: false で並べる", () => {
    const trap = "TRAP V=08 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001";
    const vm = memoryPanelViewModel(fakeView({ irqRequests: 1 << 9, trace: [trap] }), { first: 0, last: 0, focused: undefined });
    expect(vm.interrupts).toEqual([
      { vector: 8, name: "タイマー", requested: false },
      { vector: 9, name: "外部割り込み", requested: true },
    ]);
  });

  it("要求がなく、受け付けてもいなければ、空", () => {
    expect(memoryPanelViewModel(fakeView(), { first: 0, last: 0, focused: undefined }).interrupts).toEqual([]);
  });
});
