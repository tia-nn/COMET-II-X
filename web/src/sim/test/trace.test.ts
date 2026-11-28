// トレースの行の解析（docs/design/frontend.md 4.4 節、シミュレータ仕様 2 章）。
import { describe, expect, it } from "vitest";
import { TraceBuffer } from "../TraceBuffer";
import { type InstructionLine, instructionUpdates, latestInstructions, parseTraceLine } from "../trace";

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

// 「更新」欄（docs/design/frontend.md 3.5 節、4.4 節）
describe("instructionUpdates", () => {
  function inst(line: string): InstructionLine {
    const parsed = parseTraceLine(line);
    if (parsed?.kind !== "inst") throw new Error(`命令の行ではない: ${line}`);
    return parsed;
  }
  const Z = "0000,0000,0000,0000,0000,0000,0000,0000";

  it("前の行と比べて、変わった GR だけを並べる", () => {
    const prev = inst(`#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-`);
    const line = inst(`#2 PR=0012 IW=1220,0003 GR=0000,0005,0003,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-`);
    expect(instructionUpdates(prev, line)).toEqual(["GR2 ← 0003"]);
  });

  it("GR、SP、FR が変われば、その順に並べる", () => {
    const prev = inst(`#4 PR=0014 IW=2412 GR=${Z} SP=E000 FR=00 MW=-`);
    const line = inst(`#5 PR=0015 IW=7000,0001 GR=0000,0000,0000,0000,0000,0000,0000,FFFF SP=DFFF FR=02 MW=DFFF:0001`);
    expect(instructionUpdates(prev, line)).toEqual(["GR7 ← FFFF", "SP ← DFFF", "FR ← 02"]);
  });

  it("何も変わらなければ空の配列", () => {
    const prev = inst(`#7 PR=0020 IW=0000 GR=${Z} SP=E000 FR=00 MW=-`);
    const line = inst(`#8 PR=0021 IW=1100,0300 GR=${Z} SP=E000 FR=00 MW=0300:0000`);
    expect(instructionUpdates(prev, line)).toEqual([]);
  });

  it("PR は命令ごとに変わるので並べない", () => {
    const prev = inst(`#1 PR=0010 IW=6400,0020 GR=${Z} SP=E000 FR=00 MW=-`);
    const line = inst(`#2 PR=0020 IW=0000 GR=${Z} SP=E000 FR=00 MW=-`);
    expect(instructionUpdates(prev, line)).toEqual([]);
  });

  it("前の行がなく、通し番号が 1 なら、リセット時の値（GR は 0、SP は E000、FR は 0）と比べる", () => {
    const line = inst(`#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-`);
    expect(instructionUpdates(undefined, line)).toEqual(["GR1 ← 0005"]);
  });

  it("通し番号 1 で SP と FR がリセット時の値から変わった", () => {
    const line = inst(`#1 PR=0010 IW=7000,0000 GR=${Z} SP=DFFF FR=01 MW=DFFF:0000`);
    expect(instructionUpdates(undefined, line)).toEqual(["SP ← DFFF", "FR ← 01"]);
  });

  it("前の行がなく、通し番号が 1 でなければ、比べられないので undefined", () => {
    const line = inst(`#42 PR=0010 IW=1210,0005 GR=${GR} SP=E000 FR=00 MW=-`);
    expect(instructionUpdates(undefined, line)).toBeUndefined();
  });
});
