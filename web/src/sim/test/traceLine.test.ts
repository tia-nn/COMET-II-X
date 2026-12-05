// トレースの行の種類の軽い判定（web/src/sim/traceLine.ts のドキュメントコメント、シミュレータ仕様 2 章）。
import { describe, expect, it } from "vitest";
import { SVC_VECTOR, traceLineKind, trapVector } from "#/sim/traceLine";

const INST = "#1 PR=0010 IW=1200 GR=0000,0000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-";
const SVC_ENTRY = "TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001";

describe("traceLineKind", () => {
  it("行の頭で種類を決める", () => {
    expect(traceLineKind(INST)).toBe("inst");
    expect(traceLineKind(SVC_ENTRY)).toBe("trap");
    expect(traceLineKind("HALT POWEROFF")).toBe("halt");
    expect(traceLineKind("HALT DEADLOCK")).toBe("halt");
  });

  it("どの頭でもなければ undefined", () => {
    expect(traceLineKind("")).toBeUndefined();
    expect(traceLineKind("HALT")).toBeUndefined();
    expect(traceLineKind("TRAP")).toBeUndefined();
    expect(traceLineKind(` ${INST}`)).toBeUndefined();
  });

  it("形の誤りまでは確かめない", () => {
    expect(traceLineKind("#garbage")).toBe("inst");
  });
});

describe("trapVector", () => {
  it("トラップの行のベクタ番号を読む", () => {
    expect(trapVector(SVC_ENTRY)).toBe(4);
    expect(trapVector("TRAP V=08 PR=0100 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001")).toBe(8);
    expect(trapVector("TRAP V=0F PR=FFFF SP=0000 FR=00 MW=0003:0004,0002:0010,0001:0100,0000:0000")).toBe(15);
  });

  it("SVC のベクタは 4（CPU 仕様 2.4 節）", () => {
    expect(SVC_VECTOR).toBe(4);
  });

  it("トラップの行でないか、ベクタが 16 進 2 桁の大文字でなければ undefined", () => {
    expect(trapVector(INST)).toBeUndefined();
    expect(trapVector("HALT POWEROFF")).toBeUndefined();
    expect(trapVector("TRAP V=4 PR=0040")).toBeUndefined();
    expect(trapVector("TRAP V=0f PR=0040")).toBeUndefined();
  });
});
