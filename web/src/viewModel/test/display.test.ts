// ディスプレイの文字（docs/design/basic/frontend.md 2.7 節、CPU 仕様 5.3 節）。
import { describe, expect, it } from "vitest";
import { columnRuler, DISPLAY_COLUMNS, DISPLAY_ROWS, displayAddress, displayLines } from "#/viewModel/display";

function memory(entries: [number, number][]): (address: number) => number {
  const map = new Map(entries);
  return (address) => map.get(address) ?? 0;
}

describe("displayAddress", () => {
  it("E000 +（行 × 128）+ 桁", () => {
    expect(displayAddress(0, 0)).toBe(0xe000);
    expect(displayAddress(0, 79)).toBe(0xe04f);
    expect(displayAddress(1, 0)).toBe(0xe080);
    expect(displayAddress(24, 79)).toBe(0xe000 + 24 * 128 + 79);
  });
});

describe("displayLines", () => {
  it("0 で埋めた画面は、80 桁 × 25 行の空白", () => {
    const lines = displayLines(() => 0);
    expect(lines).toHaveLength(DISPLAY_ROWS);
    for (const line of lines) {
      expect(line).toBe(" ".repeat(DISPLAY_COLUMNS));
    }
  });

  it("行の間隔は 128 ワード。桁 80〜127 は表示しない", () => {
    const lines = displayLines(
      memory([
        [0xe000, 0x48],
        [0xe001, 0x49],
        [0xe050, 0x58], // 行 0 の桁 80（表示しない）
        [0xe080, 0x41], // 行 1 の桁 0
        [0xe000 + 24 * 128 + 79, 0x5a], // 行 24 の桁 79
        [0xe000 + 25 * 128, 0x59], // 行 25（表示しない）
      ]),
    );
    expect(lines[0]).toBe("HI".padEnd(80));
    expect(lines[1]).toBe("A".padEnd(80));
    expect(lines[24]).toBe(`${" ".repeat(79)}Z`);
    expect(lines.join("")).not.toContain("X");
    expect(lines.join("")).not.toContain("Y");
  });

  it("下位 8 ビットを JIS X 0201 として出し、上位 8 ビットは無視する", () => {
    const lines = displayLines(
      memory([
        [0xe000, 0x1241], // A
        [0xe001, 0x005c], // ¥
        [0xe002, 0x007e], // ‾
        [0xe003, 0x00b1], // ｱ
        [0xe004, 0x00a1], // ｡
        [0xe005, 0x00df], // ﾟ
      ]),
    );
    expect(lines[0].slice(0, 6)).toBe("A¥‾ｱ｡ﾟ");
  });

  it("図形文字でない符号（0x00〜0x1F、0x7F、0x80〜0xA0、0xE0〜0xFF）は空白", () => {
    const codes = [0x00, 0x0a, 0x1f, 0x7f, 0x80, 0xa0, 0xe0, 0xff];
    const lines = displayLines(memory(codes.map((code, i) => [0xe000 + i, code])));
    expect(lines[0]).toBe(" ".repeat(80));
  });
});

describe("columnRuler", () => {
  it("1 行目は 10 桁ごとに 10 の位、2 行目は毎桁の 1 の位。どちらも 80 文字", () => {
    const [tens, ones] = columnRuler();
    expect(tens).toHaveLength(80);
    expect(ones).toHaveLength(80);
    expect(tens.slice(0, 21)).toBe("0         1         2");
    expect(tens[70]).toBe("7");
    expect(ones.slice(0, 12)).toBe("012345678901");
    expect(ones[79]).toBe("9");
  });
});
