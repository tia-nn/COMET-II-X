import { describe, expect, it } from "vitest";
import { buildProjectSnapshot, buildSingleFileSnapshot } from "#/analysis/workspaceIndex";
import { getCompletions } from "#/features/completion";

describe("getCompletions", () => {
  it("コメント・暗黙の注釈・文字定数・ラベル欄では補完を出さない", () => {
    const src = ["MAIN    START", "LBL     LD    GR1,'AB'   注釈", "        END"].join("\n");
    const snap = buildSingleFileSnapshot({ name: "a.cas", text: src });

    // ラベル欄
    expect(getCompletions(snap, "a.cas", { line: 1, character: 2 })).toEqual([]);
    // 文字定数内
    expect(getCompletions(snap, "a.cas", { line: 1, character: 19 })).toEqual([]);
    // 暗黙の注釈内
    expect(getCompletions(snap, "a.cas", { line: 1, character: 26 })).toEqual([]);
  });

  it("ブロック外・プログラム内・マクロ本体内で命令コード候補を絞り込む", () => {
    const src = [
      "BEFORE  MACRO &A",
      "        ",
      "        END",
      "        ",
      "MAIN    START",
      "        ",
      "        END",
      "AFTER   MACRO",
      "        NOP",
      "        END",
    ].join("\n");
    const snap = buildSingleFileSnapshot({ name: "a.cas", text: src });

    // マクロ本体内 (line 1): 機械語命令 + END のみ（DS や RPUSH は出ない）
    const macroBodyLabels = getCompletions(snap, "a.cas", { line: 1, character: 8 }).map((c) => c.label);
    expect(macroBodyLabels).toContain("LD");
    expect(macroBodyLabels).toContain("LDC");
    expect(macroBodyLabels).toContain("END");
    expect(macroBodyLabels).not.toContain("DS");
    expect(macroBodyLabels).not.toContain("RPUSH");
    expect(macroBodyLabels).not.toContain("START");

    // ブロック外 (line 3): START と MACRO のみ
    const outsideLabels = getCompletions(snap, "a.cas", { line: 3, character: 8 }).map((c) => c.label);
    expect(outsideLabels).toEqual(["START", "MACRO"]);

    // プログラム内 (line 5): 機械語 + 擬似命令 + 標準マクロ + BEFORE（AFTER は後ろ定義なので出ない）
    const progLabels = getCompletions(snap, "a.cas", { line: 5, character: 8 }).map((c) => c.label);
    expect(progLabels).toContain("LD");
    expect(progLabels).toContain("DS");
    expect(progLabels).toContain("RPUSH");
    expect(progLabels).toContain("BEFORE");
    expect(progLabels).not.toContain("AFTER");
  });

  it("オペランド位置ごとに GR / 制御レジスタ / GR0 除外 / ラベルを出し分ける", () => {
    const src = [
      "MAIN    START ",
      "        GLOBAL ",
      "        LDC   GR1,",
      "        LD    GR1,",
      "        LD    GR1,DAT,",
      "        JUMP  ",
      "DAT     DC    0",
      "        END",
    ].join("\n");
    const snap = buildSingleFileSnapshot({ name: "a.cas", text: src });

    // START オペランド: DAT のみ（MAIN 自身は除外）
    expect(getCompletions(snap, "a.cas", { line: 0, character: 14 }).map((c) => c.label)).toEqual(["DAT"]);

    // GLOBAL オペランド: MAIN, DAT
    expect(getCompletions(snap, "a.cas", { line: 1, character: 15 }).map((c) => c.label)).toEqual(["MAIN", "DAT"]);

    // LDC 第 2 オペランド: 制御レジスタのみ
    expect(getCompletions(snap, "a.cas", { line: 2, character: 18 }).map((c) => c.label)).toEqual(["SP", "VTB", "KSP", "DSP"]);

    // LD 第 2 オペランド: GR0〜GR7 + アドレス候補
    const ldOp2 = getCompletions(snap, "a.cas", { line: 3, character: 18 }).map((c) => c.label);
    expect(ldOp2).toContain("GR0");
    expect(ldOp2).toContain("GR7");
    expect(ldOp2).toContain("DAT");

    // LD 第 3 オペランド（指標レジスタ x）: GR1〜GR7 のみ（GR0 除外）
    const ldOp3 = getCompletions(snap, "a.cas", { line: 4, character: 22 }).map((c) => c.label);
    expect(ldOp3).not.toContain("GR0");
    expect(ldOp3).toContain("GR1");
    expect(ldOp3).toContain("GR7");
    expect(ldOp3).not.toContain("DAT");

    // JUMP 第 1 オペランド: アドレス候補のみ
    const jumpOp1 = getCompletions(snap, "a.cas", { line: 5, character: 14 }).map((c) => c.label);
    expect(jumpOp1).toContain("DAT");
    expect(jumpOp1).not.toContain("GR1");
  });

  it("他ファイルの公開名を補完し、同名ならローカルを優先する", () => {
    const files: Record<string, string> = {
      "a.cas": ["MAIN START", "SHARED  NOP", "        CALL ", "        END"].join("\n"),
      "b.cas": ["SUB START", " GLOBAL SHARED,OTHER", "SHARED RET", "OTHER RET", " END"].join("\n"),
    };
    const snap = buildProjectSnapshot({
      configText: JSON.stringify({ format: "comet2x-project", version: 1, link: ["a.cas", "b.cas"] }),
      checkFile: (p) => (p in files ? "file" : "missing"),
      readFile: (p) => files[p] ?? "",
    });
    const candidates = getCompletions(snap, "a.cas", { line: 2, character: 13 });
    const sharedEntries = candidates.filter((c) => c.label === "SHARED");
    expect(sharedEntries).toHaveLength(1);
    expect(sharedEntries[0]?.detail).toContain("MAIN");
    expect(candidates.some((c) => c.label === "SUB")).toBe(true);
    expect(candidates.some((c) => c.label === "OTHER")).toBe(true);
  });

  it("マクロ本体内で & 入力時に replaceRange で重複を防ぐ", () => {
    const src = ["M1      MACRO &ARG", "        LAD   GR1,&", "        END"].join("\n");
    const snap = buildSingleFileSnapshot({ name: "m.cas", text: src });
    const items = getCompletions(snap, "m.cas", { line: 1, character: 19 });
    const param = items.find((c) => c.label === "&ARG");
    expect(param).toBeDefined();
    expect(param?.replaceRange).toEqual({
      start: { line: 1, character: 18 },
      end: { line: 1, character: 19 },
    });
  });
});
