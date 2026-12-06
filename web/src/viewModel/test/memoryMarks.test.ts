// メモリのダンプのワードの強調（docs/design/basic/frontend.md 2.3 節、web/src/viewModel/memoryMarks.ts のドキュメントコメント）。
import { describe, expect, it } from "vitest";
import { type MemoryMarkSource, memoryMarks } from "#/viewModel/memoryMarks";

/** PR = 0010（2 ワード命令）、SP = E000、VTB = 0000、追っていない、書き込みなし。 */
const BASE: MemoryMarkSource = { pr: 0x0010, prWords: 2, sp: 0xe000, vtb: 0x0000, focused: undefined, written: new Set() };

function marks(address: number, source: Partial<MemoryMarkSource> = {}) {
  return memoryMarks(address, { ...BASE, ...source });
}

describe("memoryMarks", () => {
  it("どの強調でもないワード", () => {
    expect(marks(0x0100)).toEqual({ label: undefined, register: false, focused: false, written: false, vector: false });
  });

  it("PR の命令は、PR から prWords ワードに枠。名前は 1 ワード目にだけ載せる", () => {
    expect(marks(0x0010)).toMatchObject({ label: "PR", register: true });
    expect(marks(0x0011)).toMatchObject({ label: undefined, register: true });
    expect(marks(0x0012)).toMatchObject({ label: undefined, register: false });
    expect(marks(0x000f)).toMatchObject({ register: false });
  });

  it("1 ワードの命令（不正命令を含む）なら、PR の 1 ワードだけ", () => {
    expect(marks(0x0010, { prWords: 1 })).toMatchObject({ register: true });
    expect(marks(0x0011, { prWords: 1 })).toMatchObject({ register: false });
  });

  it("PR の命令は FFFF から 0000 に回り込む", () => {
    expect(marks(0xffff, { pr: 0xffff })).toMatchObject({ label: "PR", register: true });
    expect(marks(0x0000, { pr: 0xffff, vtb: 0x1000 })).toMatchObject({ label: undefined, register: true });
  });

  it("SP の番地に枠と名前", () => {
    expect(marks(0xe000)).toMatchObject({ label: "SP", register: true });
    expect(marks(0xe001)).toMatchObject({ label: undefined, register: false });
  });

  it("追っているレジスタのほうだけ focused", () => {
    expect(marks(0x0010, { focused: "PR" })).toMatchObject({ focused: true });
    expect(marks(0x0011, { focused: "PR" })).toMatchObject({ focused: true });
    expect(marks(0xe000, { focused: "PR" })).toMatchObject({ focused: false });
    expect(marks(0xe000, { focused: "SP" })).toMatchObject({ focused: true });
    expect(marks(0x0010, { focused: "SP" })).toMatchObject({ focused: false });
  });

  it("PR と SP が同じ番地なら、名前は「PR SP」", () => {
    expect(marks(0x0010, { sp: 0x0010 })).toMatchObject({ label: "PR SP", register: true });
  });

  it("VTB の番地に名前。ベクタ表は VTB から 16 ワード", () => {
    expect(marks(0x0000)).toMatchObject({ label: "VTB", vector: true, register: false });
    expect(marks(0x000f)).toMatchObject({ label: undefined, vector: true });
    expect(marks(0x0010)).toMatchObject({ vector: false });
  });

  it("ベクタ表は FFFF から 0000 に回り込む", () => {
    expect(marks(0xfff8, { vtb: 0xfff8 })).toMatchObject({ label: "VTB", vector: true });
    expect(marks(0x0007, { vtb: 0xfff8 })).toMatchObject({ vector: true });
    expect(marks(0x0008, { vtb: 0xfff8 })).toMatchObject({ vector: false });
  });

  it("名前は PR、SP、VTB の順に並べる", () => {
    expect(marks(0x0040, { pr: 0x0040, sp: 0x0040, vtb: 0x0040 })).toMatchObject({ label: "PR SP VTB" });
  });

  it("直前の書き込みの番地は written。ほかの強調と重なっても、それぞれを立てる", () => {
    const written = new Set([0xdfff, 0x0010]);
    expect(marks(0xdfff, { written })).toMatchObject({ written: true, register: false });
    expect(marks(0x0010, { written })).toMatchObject({ written: true, register: true, vector: false });
    expect(marks(0xe000, { written })).toMatchObject({ written: false });
  });
});
