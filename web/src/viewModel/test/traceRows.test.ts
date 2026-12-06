// トレースの表の行（docs/design/detail/frontend.md 3.6 節、basic/frontend.md 2.6 節、web/src/viewModel/traceRows.ts のドキュメントコメント）。
import { describe, expect, it } from "vitest";
import { TraceBuffer } from "#/sim/TraceBuffer";
import { traceRows } from "#/viewModel/traceRows";

const GR = "0001,0002,0003,0004,0005,0006,0007,0008";
const SVC = `#10 PR=0102 IW=F000,0001 GR=${GR} SP=E000 FR=10 MW=-`;
const ENTRY = "TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001";
const HANDLER = "#11 PR=0040 IW=1220,0007 GR=0001,0002,0007,0004,0005,0006,0007,0008 SP=CFFC FR=00 MW=-";

function bufferOf(lines: string[], capacity = 100): TraceBuffer {
  const buffer = new TraceBuffer(capacity);
  for (const line of lines) buffer.push(line);
  return buffer;
}

describe("traceRows", () => {
  it("空のトレースなら、行はない", () => {
    expect(traceRows(bufferOf([]), 0)).toEqual([]);
  });

  it("命令の行は、解析した値に、モード、逆アセンブル、「更新」欄を足す", () => {
    const rows = traceRows(bufferOf([`#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-`]), 0);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "inst",
      n: 1,
      pr: 0x0010,
      iw: [0x1210, 0x0005],
      fr: 0x00,
      mw: undefined,
      mode: "privileged",
      asm: "LAD GR1,#0005",
      // 通し番号 1 で前の行がないので、リセット時の値と比べる
      updates: ["GR1 ← 0005"],
      latest: true,
    });
  });

  it("停止の行と、解析できない行は並べない", () => {
    const rows = traceRows(
      bufferOf([`#1 PR=0010 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`, "壊れた行", `#2 PR=0011 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`, "HALT POWEROFF"]),
      0,
    );
    expect(rows.map((row) => row.kind === "inst" && row.n)).toEqual([1, 2]);
  });

  it("latest は最後の行だけ。最後が停止の行なら、その前の命令の行", () => {
    const rows = traceRows(bufferOf([`#1 PR=0010 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`, `#2 PR=0011 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`, "HALT POWEROFF"]), 0);
    expect(rows.map((row) => row.latest)).toEqual([false, true]);
  });

  it("範囲のいちばん上の行は、範囲の外の前の行と比べる", () => {
    const trace = bufferOf([
      `#1 PR=0010 IW=0000 GR=${GR} SP=E000 FR=10 MW=-`,
      `#2 PR=0011 IW=1210,0009 GR=0009,0002,0003,0004,0005,0006,0007,0008 SP=E000 FR=10 MW=-`,
    ]);
    const rows = traceRows(trace, 1);
    expect(rows).toHaveLength(1);
    // 前の行（#1）の FR の PL が 1 なのでユーザー、GR0 だけが変わった
    expect(rows[0]).toMatchObject({ n: 2, mode: "user", updates: ["GR0 ← 0009"], latest: true });
  });

  it("前の行が残っていなければ、通し番号 1 以外の「更新」欄とモードは空", () => {
    const rows = traceRows(bufferOf([`#42 PR=0010 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`]), 0);
    expect(rows[0]).toMatchObject({ n: 42, mode: undefined, updates: undefined });
  });

  it("トラップの行は、原因、進入した後のモード、SP と FR の「更新」欄、積んだ 4 ワードを出す", () => {
    const rows = traceRows(bufferOf([SVC, ENTRY]), 0);
    expect(rows[1]).toEqual({
      kind: "trap",
      key: expect.any(String),
      mode: "privileged",
      vector: 4,
      cause: "SVC",
      updates: ["SP ← CFFC", "FR ← 00"],
      fr: 0x00,
      mw: [
        { address: 0xcfff, value: 0xe000 },
        { address: 0xcffe, value: 0x0010 },
        { address: 0xcffd, value: 0x0104 },
        { address: 0xcffc, value: 0x0001 },
      ],
      latest: true,
    });
  });

  it("トラップの後の命令の行は、GR をトラップの前の命令の行から引き継いで比べる", () => {
    const rows = traceRows(bufferOf([SVC, ENTRY, HANDLER]), 0);
    expect(rows[2]).toMatchObject({ n: 11, mode: "privileged", updates: ["GR2 ← 0007"] });
  });

  it("範囲の外の前の行がトラップの行だけで GR が分からなければ、命令の行の「更新」欄は空", () => {
    const rows = traceRows(bufferOf([ENTRY, HANDLER]), 1);
    expect(rows[0]).toMatchObject({ n: 11, updates: undefined });
  });

  it("範囲の外に前の行がなければ、トラップの行の「更新」欄は空", () => {
    const rows = traceRows(bufferOf([ENTRY]), 0);
    expect(rows[0]).toMatchObject({ kind: "trap", updates: undefined });
  });

  it("key は、トラップが続いても、範囲の頭がトラップの行でも、ぶつからない", () => {
    const again = "TRAP V=02 PR=0030 SP=CFF8 FR=00 MW=CFFB:CFFC,CFFA:0001,CFF9:0040,CFF8:9112";
    const rows = traceRows(bufferOf([ENTRY, again, SVC, ENTRY, again, HANDLER, ENTRY]), 0);
    const keys = rows.map((row) => row.key);
    expect(rows).toHaveLength(7);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("リングバッファから押し出された行は使わない（あふれた後の 0 番目から並べる）", () => {
    const trace = bufferOf(
      [`#1 PR=0010 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`, `#2 PR=0011 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`, `#3 PR=0012 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`],
      2,
    );
    const rows = traceRows(trace, 0);
    expect(rows.map((row) => row.kind === "inst" && row.n)).toEqual([2, 3]);
    // #2 の前の行は押し出されたので比べられない
    expect(rows[0]).toMatchObject({ updates: undefined, mode: undefined });
    expect(rows[1]).toMatchObject({ updates: [], mode: "privileged" });
  });
});
