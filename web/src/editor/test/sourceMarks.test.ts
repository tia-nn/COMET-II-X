// ソースのパネルに出す印の計算（docs/design/basic/frontend.md 3.5 節）。
// 桁はアセンブラと同じく Unicode の符号位置で 1 から数え、タブも 1 桁（docs/design/basic/casl2x.md 4 章）。
import { describe, expect, it } from "vitest";
import {
  columnToOffset,
  errorsByLine,
  hexFileName,
  imageWordCount,
  instructionWord,
  lineAddresses,
  lineErrorMessage,
  offsetToColumn,
  termEnd,
} from "#/editor/sourceMarks";

describe("columnToOffset（符号位置の桁から UTF-16 の位置へ）", () => {
  it("ASCII だけの行では、桁 - 1", () => {
    expect(columnToOffset("LOOP    LAD   GR1,#A", 1)).toBe(0);
    expect(columnToOffset("LOOP    LAD   GR1,#A", 19)).toBe(18);
  });

  it("タブも 1 桁", () => {
    expect(columnToOffset("\tLAD\tGR1", 6)).toBe(5);
  });

  it("サロゲートペアの文字は 1 桁で、UTF-16 では 2 つ進む", () => {
    // 𠮷 は U+20BB7
    const line = "'𠮷',#ZZ";
    expect(columnToOffset(line, 3)).toBe(3); // 閉じの '
    expect(columnToOffset(line, 5)).toBe(5); // #
    expect(line.slice(columnToOffset(line, 5))).toBe("#ZZ");
  });

  it("全角の文字（BMP）は 1 桁で、UTF-16 でも 1 つ", () => {
    expect(columnToOffset("; 全角,X", 6)).toBe(5);
  });
});

describe("offsetToColumn（UTF-16 の位置から符号位置の桁へ）", () => {
  it("行の頭は 1 桁", () => {
    expect(offsetToColumn("LOOP", 0)).toBe(1);
  });

  it("サロゲートペアの後ろは 1 桁だけ進む", () => {
    const line = "'𠮷'";
    expect(offsetToColumn(line, 1)).toBe(2);
    expect(offsetToColumn(line, 3)).toBe(3);
    expect(offsetToColumn(line, 4)).toBe(4);
  });

  it("タブも 1 桁", () => {
    expect(offsetToColumn("\t\tX", 2)).toBe(3);
  });

  it("columnToOffset と行き来できる", () => {
    const line = "A𠮷\tB全C";
    for (let column = 1; column <= 7; column++) {
      expect(offsetToColumn(line, columnToOffset(line, column))).toBe(column);
    }
  });
});

describe("termEnd（波線を引く項の終わり）", () => {
  it("次の , で終わる", () => {
    const line = "        LAD   GR1,#A,GR2";
    expect(line.slice(14, termEnd(line, 14))).toBe("GR1");
    expect(line.slice(18, termEnd(line, 18))).toBe("#A");
  });

  it("次の空白（空白もタブも）で終わる", () => {
    expect("ld    GR1".slice(0, termEnd("ld    GR1", 0))).toBe("ld");
    expect("ld\tGR1".slice(0, termEnd("ld\tGR1", 0))).toBe("ld");
  });

  it("次の ; で終わる", () => {
    expect("#A;注釈".slice(0, termEnd("#A;注釈", 0))).toBe("#A");
  });

  it("行の終わりで終わる", () => {
    expect(termEnd("#A", 0)).toBe(2);
  });

  it("引用の中の空白、,、; では終わらない", () => {
    const line = "'A, B;C',X";
    expect(line.slice(0, termEnd(line, 0))).toBe("'A, B;C'");
  });

  it("引用の中の '' は中の ' として扱う", () => {
    const line = "'IT''S A',X";
    expect(line.slice(0, termEnd(line, 0))).toBe("'IT''S A'");
  });

  it("閉じていない引用は、行の終わりまで", () => {
    const line = "'ABC, D";
    expect(termEnd(line, 0)).toBe(line.length);
  });
});

describe("lineAddresses（番地の列の表）", () => {
  it("行ごとの最初のワードの番地。1 行に複数あれば最も小さい番地", () => {
    const map = lineAddresses(
      [
        { address: 0x0003, file: "a.cas", line: 3 },
        { address: 0x0001, file: "a.cas", line: 3 },
        { address: 0x0010, file: "a.cas", line: 5 },
      ],
      "a.cas",
    );
    expect(map.get(3)).toBe(0x0001);
    expect(map.get(5)).toBe(0x0010);
    expect(map.has(4)).toBe(false);
  });

  it("ほかのファイルの行は入れない", () => {
    const map = lineAddresses([{ address: 0x0001, file: "b.cas", line: 1 }], "a.cas");
    expect(map.size).toBe(0);
  });
});

describe("errorsByLine（行ごとのエラー）", () => {
  const errors = [
    { file: "a.cas", line: 0, column: 0, message: "行のないエラー" },
    { file: "a.cas", line: 2, column: 5, message: "1 つ目" },
    { file: "b.cas", line: 2, column: 1, message: "ほかのファイル" },
    { file: "a.cas", line: 2, column: 9, message: "2 つ目" },
  ];

  it("今のファイルで行が 1 以上のものだけを、errors の順のまま行ごとにまとめる", () => {
    const map = errorsByLine(errors, "a.cas");
    expect([...map.keys()]).toEqual([2]);
    expect(map.get(2)?.map((e) => e.message)).toEqual(["1 つ目", "2 つ目"]);
  });
});

describe("lineErrorMessage（行の右の理由）", () => {
  it("1 つなら、その理由", () => {
    expect(lineErrorMessage([{ file: "a.cas", line: 1, column: 1, message: "理由" }])).toBe("理由");
  });

  it("2 つ以上なら、最初の理由と「ほか N 件」", () => {
    const text = lineErrorMessage([
      { file: "a.cas", line: 1, column: 1, message: "最初" },
      { file: "a.cas", line: 1, column: 3, message: "次" },
      { file: "a.cas", line: 1, column: 5, message: "その次" },
    ]);
    expect(text.startsWith("最初")).toBe(true);
    expect(text).toContain("ほか 2 件");
    expect(text).not.toContain("その次");
  });
});

describe("instructionWord（問題の一覧の右端の命令の語）", () => {
  it("ラベルの次の語", () => {
    expect(instructionWord("LOOP    LAD   GR1,#A")).toBe("LAD");
  });

  it("ラベルのない行（頭が空白）では、最初の語", () => {
    expect(instructionWord("        ST    GR1,#FF00")).toBe("ST");
    expect(instructionWord("\tLAD\tGR1,1")).toBe("LAD");
  });

  it("誤りを判定せず、書いたままの語を返す", () => {
    expect(instructionWord("TIMER   ld    GR1,MSG,GR2")).toBe("ld");
  });

  it("注釈の行は空", () => {
    expect(instructionWord("; tick.cas")).toBe("");
    expect(instructionWord("    ; 注釈")).toBe("");
  });
});

describe("imageWordCount（アセンブル済みのワード数）", () => {
  it("@ の行と注釈を除いた語の数", () => {
    const image = ["// 注釈", "@0000", "1210 // 0000: LAD GR1,1", "0001", "@0010", "", "8100", ""].join("\n");
    expect(imageWordCount(image)).toBe(3);
  });
});

describe("hexFileName（実行の画面に読み込むときの名前）", () => {
  it("拡張子を .hex に置き換える", () => {
    expect(hexFileName("main.cas")).toBe("main.hex");
    expect(hexFileName("tick.cas")).toBe("tick.hex");
  });
});
