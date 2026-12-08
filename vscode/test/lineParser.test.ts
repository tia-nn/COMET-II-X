import { describe, expect, it } from "vitest";
import { columnToOffset, getCursorContext, isInsideComment, isInsideString, parseLine, splitLines, termEnd } from "#/analysis/lineParser";

describe("splitLines", () => {
  it("LF と CRLF の両方を処理する", () => {
    expect(splitLines("A\nB\r\nC")).toEqual(["A", "B", "C"]);
  });
});

describe("parseLine", () => {
  it("ラベル・命令・オペランド・セミコロンコメントを分離する", () => {
    const p = parseLine(0, "LOOP\tLAD\tGR1,#0010,GR2 ; 初期化");
    expect(p.label?.text).toBe("LOOP");
    expect(p.opcode?.text).toBe("LAD");
    expect(p.operands.map((o) => o.raw)).toEqual(["GR1", "#0010", "GR2"]);
    expect(p.commentStart).toBe(p.rawText.indexOf(" ;") + 0);
    expect(p.isExplicitComment).toBe(true);
  });

  it("暗黙の注釈（; なし）の開始位置を検出する", () => {
    const p = parseLine(0, "        LD    GR1,GR2      暗黙の注釈");
    expect(p.label).toBeUndefined();
    expect(p.opcode?.text).toBe("LD");
    expect(p.operands.map((o) => o.raw)).toEqual(["GR1", "GR2"]);
    expect(p.commentStart).toBe(p.rawText.indexOf("      暗黙"));
    expect(p.isExplicitComment).toBe(false);
  });

  it("オペランドを取らない命令では ; 以降のみコメントとする", () => {
    const p = parseLine(0, "        RET   おわり");
    expect(p.opcode?.text).toBe("RET");
    expect(p.commentStart).toBeUndefined();

    const p2 = parseLine(0, "        RET   ; 戻り");
    expect(p2.commentStart).toBe(p2.rawText.indexOf(";"));
    expect(p2.isExplicitComment).toBe(true);
  });

  it("文字定数内のエスケープ '' や空白・カンマ・セミコロンで区切らない", () => {
    const p = parseLine(0, "MSG     DC    'A, B; ''C''',10 ; ok");
    expect(p.operands.map((o) => o.raw)).toEqual(["'A, B; ''C'''", "10"]);
    expect(p.stringRanges).toHaveLength(1);
    expect(p.stringRanges[0]?.closed).toBe(true);
  });

  it("末尾がカンマで終わるときは空の次オペランドを含める", () => {
    const p = parseLine(0, "        LD    GR1,");
    expect(p.operands.map((o) => o.raw)).toEqual(["GR1", ""]);
  });

  it("行頭空白のあとに ; が続く行は全体が注釈", () => {
    const p = parseLine(0, "   ; コメント");
    expect(p.label).toBeUndefined();
    expect(p.opcode).toBeUndefined();
    expect(p.commentStart).toBe(3);
  });
});

describe("文字定数・コメント・カーソル位置判定", () => {
  it("コメントと文字定数内の判定", () => {
    const p = parseLine(0, "        DC    'ABC',10   暗黙");
    const quoteIdx = p.rawText.indexOf("'");
    expect(isInsideString(p, quoteIdx + 1)).toBe(true);
    expect(isInsideString(p, quoteIdx + 5)).toBe(false);
    expect(isInsideComment(p, p.rawText.indexOf("暗黙"))).toBe(true);
    expect(isInsideComment(p, quoteIdx + 1)).toBe(false);
  });

  it("カーソル文脈を判定する", () => {
    const p = parseLine(0, "LBL     LD    GR1,='A'  注釈");
    expect(getCursorContext(p, 1).section).toBe("label");
    expect(getCursorContext(p, 8).section).toBe("opcode");
    const ctxOp0 = getCursorContext(p, 15);
    expect(ctxOp0.section).toBe("operand");
    expect(ctxOp0.operand?.index).toBe(0);
    expect(getCursorContext(p, p.rawText.indexOf("A")).section).toBe("string");
    expect(getCursorContext(p, p.rawText.indexOf("注釈")).section).toBe("comment");
  });
});

describe("columnToOffset と termEnd", () => {
  it("サロゲートペアを含む行で符号位置を UTF-16 オフセットへ変換する", () => {
    const line = "'𠮷',#ZZ";
    expect(columnToOffset(line, 5)).toBe(5);
    expect(line.slice(columnToOffset(line, 5))).toBe("#ZZ");
    expect(line.slice(5, termEnd(line, 5))).toBe("#ZZ");
  });
});
