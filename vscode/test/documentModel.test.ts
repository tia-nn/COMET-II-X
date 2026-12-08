import { describe, expect, it } from "vitest";
import { parseDocument } from "#/analysis/documentModel";

describe("parseDocument", () => {
  it("START〜END と MACRO〜END の構造を抽出する", () => {
    const src = [
      "M1      MACRO &A,&B",
      "        LAD   GR1,&A",
      "        LAD   GR2,&B",
      "        END",
      "MAIN    START BEGIN",
      "        GLOBAL SUB",
      "        DS    16",
      "BEGIN   M1    BUF,=10",
      "SUB     RET",
      "BUF     DC    'HI'",
      "        END",
    ].join("\n");

    const doc = parseDocument("main.cas", src);
    expect(doc.macros).toHaveLength(1);
    expect(doc.macros[0]?.name).toBe("M1");
    expect(doc.macros[0]?.params.map((p) => p.name)).toEqual(["&A", "&B"]);
    expect(doc.macros[0]?.paramRefs).toHaveLength(2);
    expect(doc.macros[0]?.startLine).toBe(0);
    expect(doc.macros[0]?.endLine).toBe(3);

    expect(doc.programs).toHaveLength(1);
    const prog = doc.programs[0];
    expect(prog?.name).toBe("MAIN");
    expect(prog?.startLine).toBe(4);
    expect(prog?.endLine).toBe(10);
    expect(prog?.globalSet.has("SUB")).toBe(true);
    expect(prog?.labels.map((l) => [l.name, l.kind])).toEqual([
      ["MAIN", "entry"],
      ["BEGIN", "code"],
      ["SUB", "code"],
      ["BUF", "data"],
    ]);
    expect(prog?.macroCalls.map((c) => c.name)).toEqual(["M1"]);
    expect(prog?.references.some((r) => r.name === "BUF" && r.context === "macro-arg")).toBe(true);
  });

  it("LDC / STC 第 2 オペランドの制御レジスタをラベル参照に含めない", () => {
    const src = ["KER     START", "        LDC   GR1,SP", "        LD    GR2,SP", "SP      DC    0", "        END"].join("\n");
    const doc = parseDocument("ker.cas", src);
    const refs = doc.programs[0]?.references ?? [];
    // LDC 行の SP は除外され、LD 行の SP のみが参照として記録される
    expect(refs).toHaveLength(1);
    expect(refs[0]?.line).toBe(2);
    expect(refs[0]?.name).toBe("SP");
  });

  it("END がない未完成のプログラムやマクロでも安全に閉じる", () => {
    const src = ["MAIN    START", "        NOP"].join("\n");
    const doc = parseDocument("wip.cas", src);
    expect(doc.programs).toHaveLength(1);
    expect(doc.programs[0]?.closed).toBe(false);
    expect(doc.programs[0]?.endLine).toBe(1);
  });
});
