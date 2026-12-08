import { describe, expect, it } from "vitest";
import { buildProjectSnapshot, buildSingleFileSnapshot } from "#/analysis/workspaceIndex";
import { getDefinition, getDocumentSymbols, getFoldingRanges, getReferences } from "#/features/navigation";

describe("ナビゲーション・アウトライン・折りたたみ", () => {
  it("プログラム内・他ファイル公開名・START/GLOBAL・マクロ・仮引数の定義へ移動する", () => {
    const files: Record<string, string> = {
      "a.cas": [
        "M1      MACRO &VAL",
        "        LAD   GR1,&VAL",
        "        END",
        "MAIN    START BEGIN",
        "        DS    16",
        "BEGIN   M1    LOCAL",
        "        CALL  PUB",
        "LOCAL   RET",
        "        END",
      ].join("\n"),
      "b.cas": ["SUB     START", "        GLOBAL PUB", "PUB     RET", "        END"].join("\n"),
      "extra.cas": ["EXT     START", "        CALL  PUB", "        END"].join("\n"),
    };

    const snap = buildProjectSnapshot({
      configText: JSON.stringify({ format: "comet2x-project", version: 1, link: ["a.cas", "b.cas"] }),
      checkFile: (p) => (p in files ? "file" : "missing"),
      readFile: (p) => files[p] ?? "",
      unlinkedOpenFiles: [{ name: "extra.cas", text: files["extra.cas"] }],
    });

    // START オペランド BEGIN -> a.cas:6 (index 5)
    expect(getDefinition(snap, "a.cas", { line: 3, character: 15 })).toEqual({
      file: "a.cas",
      range: { start: { line: 5, character: 0 }, end: { line: 5, character: 5 } },
    });

    // マクロ呼び出し M1 -> a.cas:1 (index 0)
    expect(getDefinition(snap, "a.cas", { line: 5, character: 9 })).toEqual({
      file: "a.cas",
      range: { start: { line: 0, character: 0 }, end: { line: 0, character: 2 } },
    });

    // マクロ仮引数 &VAL -> a.cas:1 col 14..18
    expect(getDefinition(snap, "a.cas", { line: 1, character: 19 })).toEqual({
      file: "a.cas",
      range: { start: { line: 0, character: 14 }, end: { line: 0, character: 18 } },
    });

    // 他ファイル公開名 PUB -> b.cas:3 (index 2)
    expect(getDefinition(snap, "a.cas", { line: 6, character: 15 })).toEqual({
      file: "b.cas",
      range: { start: { line: 2, character: 0 }, end: { line: 2, character: 3 } },
    });

    // リンク対象外ファイル extra.cas からは link 内公開名に飛ばない
    expect(getDefinition(snap, "extra.cas", { line: 1, character: 15 })).toBeNull();
  });

  it("標準マクロの呼び出しでは定義へ移動しない", () => {
    const snap = buildSingleFileSnapshot({
      name: "s.cas",
      text: "MAIN START\n RPUSH\n RPOP\n END",
    });
    expect(getDefinition(snap, "s.cas", { line: 1, character: 2 })).toBeNull();
  });

  it("参照検索で公開名の他プログラム同名ローカルを除外し、マクロ定義前を除外する", () => {
    const files: Record<string, string> = {
      "a.cas": ["MAIN    START", "        GLOBAL SHARE", "        DS    16", "        CALL  SHARE", "SHARE   RET", "        END"].join("\n"),
      "b.cas": ["OTHER1  START", "        CALL  SHARE", "        END", "OTHER2  START", "        CALL  SHARE", "SHARE   RET", "        END"].join("\n"),
    };

    const snap = buildProjectSnapshot({
      configText: JSON.stringify({ format: "comet2x-project", version: 1, link: ["a.cas", "b.cas"] }),
      checkFile: (p) => (p in files ? "file" : "missing"),
      readFile: (p) => files[p] ?? "",
    });

    const refs = getReferences(snap, "a.cas", { line: 4, character: 1 }, true);
    // a.cas: 定義(4), GLOBAL(1), CALL(3) + b.cas OTHER1: CALL(1)
    // OTHER2 にはローカル SHARE があるため除外される
    expect(refs.map((r) => `${r.file}:${r.range.start.line}`).sort()).toEqual(["a.cas:1", "a.cas:3", "a.cas:4", "b.cas:1"]);
  });

  it("アウトラインと折りたたみ領域を返す", () => {
    const src = [
      "M1      MACRO &A,&B",
      "        LAD   GR1,&A",
      "        END",
      "MAIN    START",
      "        GLOBAL DAT",
      "        DS    16",
      "CODE    NOP",
      "DAT     DC    1",
      "BUF     DS    4",
      "        END",
    ].join("\n");
    const snap = buildSingleFileSnapshot({ name: "o.cas", text: src });

    const symbols = getDocumentSymbols(snap, "o.cas");
    expect(symbols.map((s) => [s.name, s.kind, s.detail])).toEqual([
      ["M1", "function", "&A, &B"],
      ["MAIN", "module", ""],
    ]);
    expect(symbols[1]?.children.map((c) => [c.name, c.kind, c.detail])).toEqual([
      ["CODE", "key", ""],
      ["DAT", "constant", "GLOBAL"],
      ["BUF", "variable", ""],
    ]);

    expect(getFoldingRanges(snap, "o.cas")).toEqual([
      { startLine: 0, endLine: 2 },
      { startLine: 3, endLine: 9 },
    ]);
  });
});
