// トレースの行の解析（docs/design/frontend.md 3.6 節、シミュレータ仕様 2 章）。
import { describe, expect, it } from "vitest";
import { TraceBuffer } from "#/sim/TraceBuffer";
import {
  type InstructionLine,
  instructionMode,
  instructionUpdates,
  isInterrupt,
  latestInterrupt,
  latestWrites,
  nextState,
  parseTraceLine,
  stateBefore,
  stateBeforeLatest,
  type TrapLine,
  trapMode,
  trapUpdates,
  vectorName,
} from "#/sim/trace";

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
    // GR が 7 つしかない
    expect(parseTraceLine("#1 PR=0010 IW=1200 GR=0000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-")).toBeUndefined();
    // 16 進数は大文字
    expect(parseTraceLine(`#1 PR=00ab IW=1200 GR=${GR} SP=E000 FR=00 MW=-`)).toBeUndefined();
  });
});

// 直前の書き込み（docs/design/frontend.md 4.3 節、4.4 節、3.6 節）
describe("latestWrites", () => {
  const entry = "TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001";

  it("空なら空", () => {
    expect(latestWrites(bufferOf([]))).toEqual([]);
  });

  it("最新の命令の行の MW の番地", () => {
    const lines = [`#1 PR=0010 IW=1110,0030 GR=${GR} SP=E000 FR=00 MW=0030:0001`, `#2 PR=0012 IW=7000,0005 GR=${GR} SP=DFFF FR=00 MW=DFFF:0005`];
    expect(latestWrites(bufferOf(lines))).toEqual([0xdfff]);
  });

  it("最新の命令の行が書いていなければ、前の行を見ずに空", () => {
    const lines = [`#1 PR=0010 IW=1110,0030 GR=${GR} SP=E000 FR=00 MW=0030:0001`, `#2 PR=0012 IW=1200 GR=${GR} SP=E000 FR=00 MW=-`];
    expect(latestWrites(bufferOf(lines))).toEqual([]);
  });

  it("最新がトラップの行なら、積んだ 4 ワードの番地（積んだ順）", () => {
    const lines = [`#10 PR=0102 IW=F000,0001 GR=${GR} SP=E000 FR=10 MW=-`, entry];
    expect(latestWrites(bufferOf(lines))).toEqual([0xcfff, 0xcffe, 0xcffd, 0xcffc]);
  });

  it("トラップの後の命令の行が最新なら、その命令の行だけを見る", () => {
    const lines = [entry, `#11 PR=0040 IW=1200 GR=${GR} SP=CFFC FR=00 MW=-`];
    expect(latestWrites(bufferOf(lines))).toEqual([]);
  });

  it("番地 0 をまたいで積んだトラップフレーム", () => {
    const wrap = "TRAP V=01 PR=0030 SP=FFFE FR=00 MW=0001:0002,0000:0000,FFFF:0020,FFFE:9010";
    expect(latestWrites(bufferOf([wrap]))).toEqual([0x0001, 0x0000, 0xffff, 0xfffe]);
  });

  it("最後の停止の行は飛ばす", () => {
    const lines = [`#9 PR=0020 IW=1100,FF01 GR=${GR} SP=E000 FR=00 MW=FF01:0000`, "HALT POWEROFF"];
    expect(latestWrites(bufferOf(lines))).toEqual([0xff01]);
    // トラップフレームで電源に書いて止まった（シミュレータ仕様 2.3 節）
    const viaTrap = "TRAP V=04 PR=0040 SP=FEFF FR=00 MW=FF02:E000,FF01:0010,FF00:0104,FEFF:0001";
    expect(latestWrites(bufferOf([viaTrap, "HALT POWEROFF"]))).toEqual([0xff02, 0xff01, 0xff00, 0xfeff]);
  });
});

// 「更新」欄（docs/design/frontend.md 3.6 節）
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

// トラップの行（シミュレータ仕様 2.3 節。段階 2 から）
describe("parseTraceLine（トラップの行）", () => {
  it("SVC の例の行（シミュレータ仕様 2.3 節）", () => {
    expect(parseTraceLine("TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001")).toEqual({
      kind: "trap",
      vector: 4,
      pr: 0x0040,
      sp: 0xcffc,
      fr: 0x00,
      mw: [
        { address: 0xcfff, value: 0xe000 },
        { address: 0xcffe, value: 0x0010 },
        { address: 0xcffd, value: 0x0104 },
        { address: 0xcffc, value: 0x0001 },
      ],
    });
  });

  it("ベクタ番号は 16 進 2 桁（0F = 15）", () => {
    const line = parseTraceLine("TRAP V=0F PR=FFFF SP=0000 FR=00 MW=0003:0004,0002:0010,0001:0100,0000:0000");
    expect(line?.kind === "trap" && line.vector).toBe(15);
  });

  it("MW が 4 組でない、ベクタ番号の桁が違う、小文字の行は解析しない", () => {
    expect(parseTraceLine("TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104")).toBeUndefined();
    expect(parseTraceLine("TRAP V=04 PR=0040 SP=CFFC FR=00 MW=-")).toBeUndefined();
    expect(parseTraceLine("TRAP V=4 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001")).toBeUndefined();
    expect(parseTraceLine("TRAP V=04 PR=00a0 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001")).toBeUndefined();
  });
});

describe("段階 2 の「更新」欄とモードの列", () => {
  function inst(line: string): InstructionLine {
    const parsed = parseTraceLine(line);
    if (parsed?.kind !== "inst") throw new Error(`命令の行ではない: ${line}`);
    return parsed;
  }
  function trap(line: string): TrapLine {
    const parsed = parseTraceLine(line);
    if (parsed?.kind !== "trap") throw new Error(`トラップの行ではない: ${line}`);
    return parsed;
  }
  const svc = inst(`#10 PR=0102 IW=F000,0001 GR=${GR} SP=E000 FR=10 MW=-`);
  const entry = trap("TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001");

  it("トラップの行は、前の行と比べて SP と FR を並べる。PR は並べない", () => {
    expect(trapUpdates(svc, entry)).toEqual(["SP ← CFFC", "FR ← 00"]);
  });

  it("トラップの行で SP が変わらなければ（特権モードからのトラップ）、FR だけ", () => {
    const kernel = inst(`#3 PR=0040 IW=9112 GR=${GR} SP=CFFC FR=01 MW=-`);
    const again = trap("TRAP V=01 PR=0030 SP=CFF8 FR=00 MW=CFFB:CFFC,CFFA:0001,CFF9:0040,CFF8:9112");
    expect(trapUpdates(kernel, again)).toEqual(["SP ← CFF8", "FR ← 00"]);
    const same = trap("TRAP V=04 PR=0040 SP=CFFC FR=01 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001");
    expect(trapUpdates(kernel, same)).toEqual([]);
  });

  it("トラップの行の前の行がなければ undefined", () => {
    expect(trapUpdates(undefined, entry)).toBeUndefined();
  });

  it("PL が変わっても FR ← xx の形のまま（IRET で 00 → 10）", () => {
    const before = inst(`#7 PR=001B IW=7000,0000 GR=${GR} SP=DFFC FR=00 MW=DFFC:0000`);
    const iret = inst(`#8 PR=001D IW=A000 GR=${GR} SP=E000 FR=10 MW=-`);
    expect(instructionUpdates(before, iret)).toEqual(["SP ← E000", "FR ← 10"]);
  });

  it("トラップの後の命令の行は、トラップの行の SP と FR、その前の命令の行の GR と比べる", () => {
    const state = nextState(nextState(undefined, svc), entry);
    expect(state).toEqual({ gr: svc.gr, sp: 0xcffc, fr: 0x00 });
    const handler = inst("#11 PR=0040 IW=1220,0007 GR=0001,0002,0007,0004,0005,0006,0007,0008 SP=CFFC FR=00 MW=-");
    expect(instructionUpdates(state, handler)).toEqual(["GR2 ← 0007"]);
  });

  it("前がトラップの行だけで GR が分からなければ、命令の行の「更新」欄は undefined", () => {
    const state = nextState(undefined, entry);
    const handler = inst(`#11 PR=0040 IW=1220,0007 GR=${GR} SP=CFFC FR=00 MW=-`);
    expect(instructionUpdates(state, handler)).toBeUndefined();
  });

  it("命令の行のモードは、実行したときのモード（1 つ前の行の PL）", () => {
    const iret = inst(`#8 PR=001D IW=A000 GR=${GR} SP=E000 FR=10 MW=-`);
    const kernel = inst(`#7 PR=001B IW=7000,0000 GR=${GR} SP=DFFC FR=00 MW=DFFC:0000`);
    expect(instructionMode(kernel, iret)).toBe("privileged");
    expect(instructionMode(iret, inst(`#9 PR=0100 IW=1210,0041 GR=${GR} SP=E000 FR=10 MW=-`))).toBe("user");
    // トラップの行の後はハンドラなので特権
    expect(instructionMode(nextState(undefined, entry), inst(`#11 PR=0040 IW=1220,0007 GR=${GR} SP=CFFC FR=00 MW=-`))).toBe("privileged");
  });

  it("PL 以外のビットはモードに関わらない（FR = 07 は特権、FR = 17 はユーザー）", () => {
    const line = inst(`#2 PR=0012 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`);
    expect(instructionMode(inst(`#1 PR=0010 IW=0000 GR=${GR} SP=E000 FR=07 MW=-`), line)).toBe("privileged");
    expect(instructionMode(inst(`#1 PR=0010 IW=0000 GR=${GR} SP=E000 FR=17 MW=-`), line)).toBe("user");
  });

  it("前の行がなければ、通し番号 1 はリセット時の特権、それ以外は undefined", () => {
    expect(instructionMode(undefined, inst(`#1 PR=0010 IW=0000 GR=${GR} SP=E000 FR=10 MW=-`))).toBe("privileged");
    expect(instructionMode(undefined, inst(`#42 PR=0010 IW=0000 GR=${GR} SP=E000 FR=00 MW=-`))).toBeUndefined();
  });

  it("トラップの行のモードは、進入した後のモード", () => {
    expect(trapMode(entry)).toBe("privileged");
  });
});

// ベクタ番号の原因（CPU 仕様 2.4 節）
describe("isInterrupt", () => {
  it("ベクタ 8〜15 だけが割り込み（CPU 仕様 2.4 節）", () => {
    for (const v of [0, 1, 2, 3, 4, 7, 16]) {
      expect(isInterrupt(v)).toBe(false);
    }
    for (const v of [8, 9, 15]) {
      expect(isInterrupt(v)).toBe(true);
    }
  });
});

describe("latestInterrupt（frontend.md 4.3 節）", () => {
  const GR = "0000,0000,0000,0000,0000,0000,0000,0000";
  const INST = `#5 PR=0016 IW=1221,0001 GR=${GR} SP=E000 FR=08 MW=-`;
  const TIMER = "TRAP V=08 PR=0050 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0008,DFFD:0018,DFFC:0000";
  const SVC = "TRAP V=04 PR=0040 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0008,DFFD:0018,DFFC:0001";
  const buffer = (...lines: string[]) => {
    const trace = new TraceBuffer(16);
    for (const line of lines) {
      trace.push(line);
    }
    return trace;
  };

  it("最新の行が割り込みのトラップの行なら、そのベクタ", () => {
    expect(latestInterrupt(buffer(INST, TIMER))).toBe(8);
    expect(latestInterrupt(buffer(TIMER))).toBe(8);
    expect(latestInterrupt(buffer(TIMER.replace("V=08", "V=0F")))).toBe(15);
  });

  it("最新の行が命令の行か、割り込みでないトラップの行なら undefined", () => {
    expect(latestInterrupt(buffer(TIMER, INST))).toBeUndefined();
    expect(latestInterrupt(buffer(INST, SVC))).toBeUndefined();
    expect(latestInterrupt(buffer())).toBeUndefined();
  });

  it("停止の行と、解析できない行は飛ばす", () => {
    expect(latestInterrupt(buffer(TIMER, "HALT POWEROFF"))).toBe(8);
    expect(latestInterrupt(buffer(TIMER, "zz"))).toBe(8);
  });
});

describe("vectorName", () => {
  it("決まっている番号", () => {
    expect([0, 1, 2, 3, 4, 8].map(vectorName)).toEqual(["不正命令", "特権違反", "ダブルフォルト", "ページフォールト", "SVC", "タイマー"]);
  });
  it("5〜7 は予約、9〜15 は外部割り込み", () => {
    expect([5, 6, 7].map(vectorName)).toEqual(["予約", "予約", "予約"]);
    expect([9, 15].map(vectorName)).toEqual(["外部割り込み", "外部割り込み"]);
  });
});

// 最新のステップを実行する前の状態（レジスタのパネルの強調。docs/design/frontend.md 4.2 節）
describe("stateBeforeLatest", () => {
  const G1 = "0001,0000,0000,0000,0000,0000,0000,0000";
  const G2 = "0002,0000,0000,0000,0000,0000,0000,0000";
  const g = (first: number) => [first, 0, 0, 0, 0, 0, 0, 0];
  const svc = `#10 PR=0102 IW=F000,0001 GR=${G1} SP=E000 FR=10 MW=-`;
  const entry = "TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001";

  it("空のトレース、命令の行が 1 つだけなら undefined", () => {
    expect(stateBeforeLatest(bufferOf([]))).toBeUndefined();
    expect(stateBeforeLatest(bufferOf([svc]))).toBeUndefined();
  });

  it("最新が命令の行なら、1 つ前の命令の行", () => {
    const lines = [`#1 PR=0010 IW=0000 GR=${G1} SP=E000 FR=00 MW=-`, `#2 PR=0011 IW=0000 GR=${G2} SP=DFFF FR=01 MW=-`];
    expect(stateBeforeLatest(bufferOf(lines))).toEqual({ gr: g(1), sp: 0xe000, fr: 0x00 });
  });

  it("最新がトラップの行なら、その前の命令の行（SVC の行）", () => {
    expect(stateBeforeLatest(bufferOf([svc, entry]))).toEqual({ gr: g(1), sp: 0xe000, fr: 0x10 });
  });

  it("最新がトラップの後の命令の行なら、SP と FR はトラップの行から、GR はその前の命令の行から", () => {
    const handler = `#11 PR=0040 IW=1200,0002 GR=${G2} SP=CFFC FR=00 MW=-`;
    expect(stateBeforeLatest(bufferOf([svc, entry, handler]))).toEqual({ gr: g(1), sp: 0xcffc, fr: 0x00 });
  });

  it("トラップの行が続いたら（フォールトの繰り返し）、1 つ前のトラップの行。GR は前の命令の行から", () => {
    const again = "TRAP V=00 PR=0040 SP=CFF8 FR=00 MW=CFFB:CFFC,CFFA:0000,CFF9:0040,CFF8:FF00";
    expect(stateBeforeLatest(bufferOf([svc, entry, again]))).toEqual({ gr: g(1), sp: 0xcffc, fr: 0x00 });
  });

  it("前にトラップの行しか残っていなければ、GR は undefined", () => {
    const handler = `#11 PR=0040 IW=1200,0002 GR=${G2} SP=CFFC FR=00 MW=-`;
    expect(stateBeforeLatest(bufferOf([entry, handler]))).toEqual({ gr: undefined, sp: 0xcffc, fr: 0x00 });
  });

  it("停止の行は飛ばす（電源オフの後は、電源に書いた命令の行の 1 つ前）", () => {
    const lines = [`#1 PR=0010 IW=0000 GR=${G1} SP=E000 FR=00 MW=-`, `#2 PR=0011 IW=1100,FF01 GR=${G1} SP=E000 FR=00 MW=FF01:0001`, "HALT POWEROFF"];
    expect(stateBeforeLatest(bufferOf(lines))).toEqual({ gr: g(1), sp: 0xe000, fr: 0x00 });
  });

  it("トラップの行の後に電源オフ（トラップフレームで電源に書いた）なら、トラップの前の行", () => {
    expect(stateBeforeLatest(bufferOf([svc, entry, "HALT POWEROFF"]))).toEqual({ gr: g(1), sp: 0xe000, fr: 0x10 });
  });

  it("stateBefore の index 0 は undefined", () => {
    expect(stateBefore(bufferOf([svc]), 0)).toBeUndefined();
  });
});
