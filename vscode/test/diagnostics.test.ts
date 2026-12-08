import { describe, expect, it } from "vitest";
import { convertCasl2xError } from "#/analysis/diagnostics";

describe("convertCasl2xError", () => {
  it("line >= 1, column >= 1 のエラーを UTF-16 範囲へ変換する", () => {
    const src = "        DC    '𠮷',#ZZ";
    const diag = convertCasl2xError(
      {
        file: "a.cas",
        line: 1,
        column: 19,
        message: "16 進定数エラー",
        stage: "assemble",
      },
      () => src,
    );
    expect(diag.line).toBe(0);
    expect(src.slice(diag.startCol, diag.endCol)).toBe("#ZZ");
    expect(diag.source).toBe("casl2x");
    expect(diag.message).toBe("16 進定数エラー");
  });

  it("column === 0 のときは最初の非空白文字から行末（末尾空白を除く）までを対象とする", () => {
    const src = "MAIN    START   ";
    const diag = convertCasl2xError(
      {
        file: "a.cas",
        line: 1,
        column: 0,
        message: "END がない",
        stage: "assemble",
      },
      () => src,
    );
    expect(diag.startCol).toBe(0);
    expect(diag.endCol).toBe(13);
  });

  it("line === 0 のときは 1 行目先頭 0..0 に配置する", () => {
    const diag = convertCasl2xError(
      {
        file: "",
        line: 0,
        column: 0,
        message: "プログラムが 1 つもない",
        stage: "link",
      },
      () => undefined,
    );
    expect(diag.file).toBe("");
    expect(diag.line).toBe(0);
    expect(diag.startCol).toBe(0);
    expect(diag.endCol).toBe(0);
    expect(diag.message).toBe("[リンク] プログラムが 1 つもない");
  });
});
