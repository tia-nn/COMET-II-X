// 番地の計算（web/src/viewModel/address.ts のドキュメントコメント）。番地は 16 ビットで、FFFF の次は 0000 に回り込む。
import { describe, expect, it } from "vitest";
import { inRange } from "#/viewModel/address";

describe("inRange", () => {
  it("start から count ワードの中なら true", () => {
    expect(inRange(0x0010, 0x0010, 2)).toBe(true);
    expect(inRange(0x0011, 0x0010, 2)).toBe(true);
  });

  it("start より前と、count ワードの後は false", () => {
    expect(inRange(0x000f, 0x0010, 2)).toBe(false);
    expect(inRange(0x0012, 0x0010, 2)).toBe(false);
  });

  it("count が 0 なら、どの番地も入らない", () => {
    expect(inRange(0x0010, 0x0010, 0)).toBe(false);
  });

  it("FFFF の次は 0000 に回り込む", () => {
    expect(inRange(0xffff, 0xffff, 2)).toBe(true);
    expect(inRange(0x0000, 0xffff, 2)).toBe(true);
    expect(inRange(0x0001, 0xffff, 2)).toBe(false);
    expect(inRange(0xfffe, 0xffff, 2)).toBe(false);
    // ベクタ表（16 ワード）が FFF8 から始まるとき
    expect(inRange(0x0007, 0xfff8, 16)).toBe(true);
    expect(inRange(0x0008, 0xfff8, 16)).toBe(false);
  });

  it("64K ワードなら、どの番地も入る", () => {
    expect(inRange(0x0000, 0x1234, 0x10000)).toBe(true);
    expect(inRange(0x1233, 0x1234, 0x10000)).toBe(true);
  });
});
