import { describe, expect, it } from "vitest";
import { buildProjectSnapshot, buildSingleFileSnapshot } from "#/analysis/workspaceIndex";
import { getHover } from "#/features/hover";

describe("getHover", () => {
  const sample = [
    "M1      MACRO &X",
    "        LAD   GR1,&X",
    "        END",
    "MAIN    START BEGIN",
    "        DS    16",
    "BEGIN   LDC   GR1,SP",
    "        LD    GR2,SP",
    "        M1    -1",
    "        ORG   #0040",
    "SP      DC    'AB',#00FF",
    "        END",
  ].join("\n");

  it("命令・特権命令・アセンブラ命令・ユーザーマクロにホバーを出す", () => {
    const snap = buildSingleFileSnapshot({ name: "a.cas", text: sample });

    const hLdc = getHover(snap, "a.cas", { line: 5, character: 9 });
    expect(hLdc?.markdown).toContain("LDC");
    expect(hLdc?.markdown).toContain("特権命令");
    expect(hLdc?.markdown).toContain("ベクタ 1 番");

    const hLd = getHover(snap, "a.cas", { line: 6, character: 9 });
    expect(hLd?.markdown).toContain("LD r,adr[,x]");
    expect(hLd?.markdown).toContain("LD r1,r2");

    const hDs = getHover(snap, "a.cas", { line: 4, character: 9 });
    expect(hDs?.markdown).toContain("アセンブラ命令");

    const hMacro = getHover(snap, "a.cas", { line: 7, character: 8 });
    expect(hMacro?.markdown).toContain("M1");
    expect(hMacro?.markdown).toContain("&X");
    expect(hMacro?.markdown).toContain("LAD   GR1,&X");
  });

  it("制御レジスタは LDC/STC 第 2 オペランドでのみ制御レジスタとして表示する", () => {
    const snap = buildSingleFileSnapshot({ name: "a.cas", text: sample });

    // LDC GR1,SP -> 制御レジスタ
    const crHover = getHover(snap, "a.cas", { line: 5, character: 18 });
    expect(crHover?.markdown).toContain("制御レジスタ #0");

    // LD GR2,SP -> 同名ラベル SP
    const lblHover = getHover(snap, "a.cas", { line: 6, character: 18 });
    expect(lblHover?.markdown).toContain("ラベル");
    expect(lblHover?.markdown).toContain("a.cas:10");
  });

  it("GR0 には指標レジスタ不可の説明を含める", () => {
    const snap = buildSingleFileSnapshot({
      name: "g.cas",
      text: "MAIN START\n LAD GR0,1\n END",
    });
    const h = getHover(snap, "g.cas", { line: 1, character: 6 });
    expect(h?.markdown).toContain("GR0");
    expect(h?.markdown).toContain("使えない");
  });

  it("数値定数の換算表を出し、ORG/DS では補足をつける", () => {
    const snap = buildSingleFileSnapshot({ name: "a.cas", text: sample });

    const hNeg = getHover(snap, "a.cas", { line: 7, character: 15 });
    expect(hNeg?.markdown).toContain("#FFFF");
    expect(hNeg?.markdown).toContain("65535");
    expect(hNeg?.markdown).toContain("-1");

    const hOrg = getHover(snap, "a.cas", { line: 8, character: 15 });
    expect(hOrg?.markdown).toContain("#0040");
    expect(hOrg?.markdown).toContain("丸めを行わず");
  });

  it("文字定数とコメント内ではホバーを出さない", () => {
    const src = ["MAIN    START", "        DC    'LD'  LD", "        END"].join("\n");
    const snap = buildSingleFileSnapshot({ name: "s.cas", text: src });
    expect(getHover(snap, "s.cas", { line: 1, character: 15 })).toBeNull();
    expect(getHover(snap, "s.cas", { line: 1, character: 20 })).toBeNull();
  });

  it("マクロ仮引数に定義位置を表示する", () => {
    const snap = buildSingleFileSnapshot({ name: "a.cas", text: sample });
    const h = getHover(snap, "a.cas", { line: 1, character: 18 });
    expect(h?.markdown).toContain("&X");
    expect(h?.markdown).toContain("a.cas:1");
  });

  it("プロジェクトのリンク成功時は解決番地を表示する", () => {
    const files: Record<string, string> = {
      "main.cas": ["MAIN START BEGIN", " DS 16", "BEGIN CALL SUB", " HLT", " END"].join("\n"),
      "sub.cas": ["SUB START", " RET", " END"].join("\n"),
    };
    const snap = buildProjectSnapshot({
      configText: JSON.stringify({ format: "comet2x-project", version: 1, link: ["main.cas", "sub.cas"] }),
      checkFile: (p) => (p in files ? "file" : "missing"),
      readFile: (p) => files[p] ?? "",
    });

    const h = getHover(snap, "main.cas", { line: 2, character: 15 });
    expect(h?.markdown).toContain("SUB");
    expect(h?.markdown).toContain("入口名");
    expect(h?.markdown).toContain("#0013");
  });
});
