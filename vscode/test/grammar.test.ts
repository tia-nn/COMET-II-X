import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(__dirname, "..");

function readJson(relPath: string): Record<string, unknown> {
  const raw = fs.readFileSync(path.join(rootDir, relPath), "utf8");
  return JSON.parse(raw) as Record<string, unknown>;
}

describe("静的定義ファイル（package.json / language-configuration / tmLanguage / snippets）", () => {
  it("package.json の contributes と設定キーが基本設計どおりである", () => {
    const pkg = readJson("package.json");
    const contributes = pkg.contributes as Record<string, unknown>;
    const langs = contributes.languages as Array<Record<string, unknown>>;
    expect(langs[0]?.id).toBe("casl2x");
    expect(langs[0]?.extensions).toEqual([".cas"]);

    const cfg = contributes.configuration as { properties: Record<string, { default: unknown }> };
    expect(cfg.properties["casl2x.diagnostics.enabled"]?.default).toBe(true);
    expect(cfg.properties["casl2x.diagnostics.debounceMs"]?.default).toBe(300);
    expect(cfg.properties["casl2x.project.configFile"]?.default).toBe("project.json");
  });

  it("language-configuration.json はコメントと wordPattern を持ち autoClosingPairs が空である", () => {
    const lc = readJson("language-configuration.json");
    expect((lc.comments as { lineComment: string }).lineComment).toBe(";");
    expect(lc.autoClosingPairs).toEqual([]);
    const wordRegex = new RegExp(lc.wordPattern as string);
    expect(wordRegex.test("GR1")).toBe(true);
    expect(wordRegex.test("&ARG")).toBe(true);
    expect(wordRegex.test("#0010")).toBe(true);
    expect(wordRegex.test("-12")).toBe(true);
  });

  it("snippets/casl2x.json に start, kstart, macro が定義されている", () => {
    const snippets = readJson("snippets/casl2x.json") as Record<string, { prefix: string }>;
    const prefixes = Object.values(snippets).map((s) => s.prefix);
    expect(prefixes).toContain("start");
    expect(prefixes).toContain("kstart");
    expect(prefixes).toContain("macro");
  });

  it("syntaxes/casl2x.tmLanguage.json のスコープと正規表現が有効である", () => {
    const grammar = readJson("syntaxes/casl2x.tmLanguage.json");
    expect(grammar.scopeName).toBe("source.casl2x");

    const repo = grammar.repository as Record<string, Record<string, unknown>>;
    const text = JSON.stringify(grammar);
    expect(text).toContain("comment.line.implicit.casl2x");
    expect(text).toContain("variable.language.control-register.casl2x");
    expect(text).toContain("keyword.mnemonic.privileged.casl2x");

    // Oniguruma で使える基本的な正規表現としてコンパイルできるか検査
    const collectRegexes = (obj: unknown): string[] => {
      if (typeof obj !== "object" || obj === null) return [];
      const list: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        if ((k === "match" || k === "begin" || k === "end") && typeof v === "string") {
          list.push(v);
        } else {
          list.push(...collectRegexes(v));
        }
      }
      return list;
    };
    for (const pattern of collectRegexes(repo)) {
      expect(() => new RegExp(pattern)).not.toThrow();
    }
  });
});
