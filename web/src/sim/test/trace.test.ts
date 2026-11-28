// トレースの行の解析（docs/design/frontend.md 4.4 節、シミュレータ仕様 2 章）。
import { describe, expect, it } from "vitest";
import { TraceBuffer } from "../TraceBuffer";
import { latestInstructions, parseTraceLine } from "../trace";

const GR = "0001,0002,0003,0004,0005,0006,0007,0008";

function bufferOf(lines: string[], capacity = 100): TraceBuffer {
  const buffer = new TraceBuffer(capacity);
  for (const line of lines) buffer.push(line);
  return buffer;
}

describe("parseTraceLine", () => {
  it("1 ワード長の命令の行", () => {
    expect(parseTraceLine(`#3 PR=0014 IW=2412 GR=${GR} SP=E000 FR=01 MW=-`)).toEqual({
      kind: "inst",
      n: 3,
      pr: 0x0014,
      iw: [0x2412],
      gr: [1, 2, 3, 4, 5, 6, 7, 8],
      sp: 0xe000,
      fr: 0x01,
      mw: undefined,
    });
  });

  it("2 ワード長の命令の行と、メモリへの書き込み", () => {
    const line = parseTraceLine(`#12345 PR=FFFE IW=1100,FF01 GR=${GR} SP=DFFF FR=1F MW=FF01:ABCD`);
    expect(line).toMatchObject({ kind: "inst", n: 12345, pr: 0xfffe, iw: [0x1100, 0xff01], sp: 0xdfff, fr: 0x1f });
    expect(line?.kind === "inst" && line.mw).toEqual({ address: 0xff01, value: 0xabcd });
  });

  it("GR の値は大きい値も符号なしの 16 ビットで読む", () => {
    const line = parseTraceLine("#1 PR=0010 IW=1210,FFFF GR=FFFF,8000,7FFF,0000,0000,0000,0000,0000 SP=E000 FR=02 MW=-");
    expect(line?.kind === "inst" && line.gr.slice(0, 3)).toEqual([0xffff, 0x8000, 0x7fff]);
  });

  it("停止の行（POWEROFF、ILLEGAL）", () => {
    expect(parseTraceLine("HALT POWEROFF")).toEqual({ kind: "halt", reason: "POWEROFF" });
    expect(parseTraceLine("HALT ILLEGAL")).toEqual({ kind: "halt", reason: "ILLEGAL" });
  });

  it("段階 1 の形でない行は undefined", () => {
    expect(parseTraceLine("")).toBeUndefined();
    expect(parseTraceLine("TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001")).toBeUndefined();
    // GR が 7 つしかない
    expect(parseTraceLine("#1 PR=0010 IW=1200 GR=0000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-")).toBeUndefined();
    // 16 進数は大文字
    expect(parseTraceLine(`#1 PR=00ab IW=1200 GR=${GR} SP=E000 FR=00 MW=-`)).toBeUndefined();
  });
});

describe("latestInstructions", () => {
  it("空なら、どちらもない", () => {
    expect(latestInstructions(bufferOf([]))).toEqual({ latest: undefined, previous: undefined });
  });

  it("命令の行が 1 つなら、前の行はない", () => {
    const result = latestInstructions(bufferOf([`#1 PR=0010 IW=1200 GR=${GR} SP=E000 FR=00 MW=-`]));
    expect(result.latest?.n).toBe(1);
    expect(result.previous).toBeUndefined();
  });

  it("最新の 2 つの命令の行を返す", () => {
    const lines = [1, 2, 3].map((n) => `#${n} PR=0010 IW=1200 GR=${GR} SP=E000 FR=00 MW=-`);
    const result = latestInstructions(bufferOf(lines));
    expect(result.latest?.n).toBe(3);
    expect(result.previous?.n).toBe(2);
  });

  it("最後の停止の行は飛ばす", () => {
    const lines = [`#8 PR=001E IW=1200 GR=${GR} SP=E000 FR=00 MW=-`, `#9 PR=0020 IW=1100,FF01 GR=${GR} SP=E000 FR=00 MW=FF01:0000`, "HALT POWEROFF"];
    const result = latestInstructions(bufferOf(lines));
    expect(result.latest?.n).toBe(9);
    expect(result.previous?.n).toBe(8);
  });

  it("リングバッファから捨てられた行は見ない", () => {
    const lines = [1, 2, 3, 4].map((n) => `#${n} PR=0010 IW=1200 GR=${GR} SP=E000 FR=00 MW=-`);
    const result = latestInstructions(bufferOf(lines, 1));
    expect(result.latest?.n).toBe(4);
    expect(result.previous).toBeUndefined();
  });
});
