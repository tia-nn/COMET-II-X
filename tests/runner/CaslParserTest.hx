import CaslRig.assertErrors;
import CaslRig.assertWords;
import CaslRig.program;
import utest.Assert;
import utest.Test;

/**
	CASL II/X の字句・構文のテスト。`Casl2x.build` を通して確かめる。

	期待値の基準:
	- CASL II/X 仕様 1.3 節（空白にタブ、英大文字だけ、文字定数の符号、数の書き方）、1.4 節（オペランドのない命令のコメントに `;`）
	- 全体の仕様 2.2.1 節（行の形、ラベルの綴り）、2.2.3 節（定数）、2.2.5 節（リテラル）
	- docs/design/detail/casl2x.md 2.1 節（`GR8` はラベル、10 進定数の `+`、CRLF、列は Unicode の符号位置で数える）

	`program` の本体は 3 行目から（1 行目が START、2 行目が `ORG 16`）。番地は 0x0010 から。
**/
class CaslParserTest extends Test {
	// --- 空白、行の形 ---
	function testTabIsBlank() {
		assertWords(program(["\tLAD\tGR1,5", "LBL\tLAD \t GR2,6"]), 0x10, [0x1210, 0x0005, 0x1220, 0x0006]);
	}

	function testCrLf() {
		assertWords(program(["        LAD   GR1,5\r", "        RET\r"]), 0x10, [0x1210, 0x0005, 0x8100]);
	}

	function testCommentAndBlankLines() {
		assertWords(program(["; 注釈行", "", "   ", "   ; 空白の後の注釈行", "\t", "        RET"]), 0x10, [0x8100]);
	}

	/** オペランドのある命令は、空白の後に `;` なしでコメントを書ける。 **/
	function testCommentAfterOperands() {
		assertWords(program(["        LAD   GR1,5 ここはコメント, 'x'"]), 0x10, [0x1210, 0x0005]);
	}

	/** オペランドのない命令のコメントには `;` が要る（CASL II/X 仕様 1.4 節）。 **/
	function testNoOperandNeedsSemicolon() {
		assertWords(program(["        RET   ; コメント", "        NOP ;"]), 0x10, [0x8100, 0x0000]);
		assertErrors(program(["        RET   FOO"]), ["3:15"]);
	}

	function testLowercaseIsError() {
		assertErrors(program(["        lad   GR1,5"]), ["3:9"]);
		assertErrors(program(["lbl     LAD   GR1,5"]), ["3:1"]);
		assertErrors(program(["        LAD   gr1,5"]), ["3:15"]);
	}

	// --- ラベル ---

	function testLabelSpelling() {
		assertWords(program(["ABCDEFGH LAD  GR1,ABCDEFGH", "A1      NOP"]), 0x10, [0x1210, 0x0010, 0x0000]);
		assertErrors(program(["ABCDEFGHI LAD GR1,5"]), ["3:1"]); // 9 文字
		assertErrors(program(["1ABC    NOP"]), ["3:1"]); // 先頭が数字
		assertErrors(program(["        LAD   GR1,A_B"]), ["3:19"]);
	}

	/** `GR0`〜`GR7` は予約語。`GR8` はふつうのラベルで、`LD GR1,GR8` は `r,adr` の形になる（docs/design/detail/casl2x.md 2.1 節）。 **/
	function testReservedWords() {
		assertErrors(program(["GR0     NOP"]), ["3:1"]);
		assertErrors(program(["GR7     NOP"]), ["3:1"]);
		assertWords(program(["        LD    GR1,GR8", "GR8     DC    7", "GR10    DC    8"]), 0x10, [0x1010, 0x0012, 0x0007, 0x0008]);
	}

	// --- 10 進定数 ---

	function testDecimal() {
		assertWords(program(["        DC    0,1,32767,-32768,-1,65535,65536,70000,+5,+0,-0"]), 0x10, [
			0x0000,
			0x0001,
			0x7FFF,
			0x8000,
			0xFFFF,
			0xFFFF,
			0x0000,
			70000 & 0xFFFF,
			0x0005,
			0x0000,
			0x0000
		]);
	}

	/** 桁の多い定数も下位 16 ビット（CASL II/X 仕様 1.3 節）。 **/
	function testLongDecimal() {
		// 123456789012345678901234567890 mod 65536 = 0x0AD2、その負は 0xF52E
		assertWords(program(["        DC    123456789012345678901234567890,-123456789012345678901234567890"]), 0x10, [0x0AD2, 0xF52E]);
	}

	function testBadDecimal() {
		assertErrors(program(["        DC    -"]), ["3:15"]);
		assertErrors(program(["        DC    +"]), ["3:15"]);
		assertErrors(program(["        DC    12A"]), ["3:15"]);
		assertErrors(program(["        DC    1,--1"]), ["3:17"]);
	}

	// --- 16 進定数 ---

	function testHex() {
		assertWords(program(["        DC    #0000,#FFFF,#00AB,#1F2E"]), 0x10, [0x0000, 0xFFFF, 0x00AB, 0x1F2E]);
	}

	/** 4 桁ちょうどで、英字は大文字だけ。 **/
	function testBadHex() {
		assertErrors(program(["        DC    #12"]), ["3:15"]);
		assertErrors(program(["        DC    #12345"]), ["3:15"]);
		assertErrors(program(["        DC    #00ab"]), ["3:15"]);
		assertErrors(program(["        DC    #"]), ["3:15"]);
		assertErrors(program(["        DC    #00G0"]), ["3:15"]);
	}

	// --- 文字定数 ---

	function testString() {
		assertWords(program(["        DC    'AB'"]), 0x10, [0x0041, 0x0042]);
		assertWords(program(["        DC    'It''s'"]), 0x10, [0x0049, 0x0074, 0x0027, 0x0073]);
		assertWords(program(["        DC    ''''"]), 0x10, [0x0027]);
	}

	/** 文字定数の中の `,`、`;`、空白では切らない。 **/
	function testStringKeepsSeparators() {
		assertWords(program(["        DC    'A,B; C',1"]), 0x10, [0x41, 0x2C, 0x42, 0x3B, 0x20, 0x43, 0x0001]);
	}

	/** 間隔と ASCII の図形文字（0x20〜0x7E）だけ（CASL II/X 仕様 1.3 節の仮置き）。 **/
	function testStringCharacterRange() {
		assertWords(program(["        DC    ' ~!'"]), 0x10, [0x20, 0x7E, 0x21]);
		assertErrors(program(["        DC    'é'"]), ["3:15"]);
		assertErrors(program(["        DC    'A\tB'"]), ["3:15"]);
		assertErrors(program(["        DC    '¥'"]), ["3:15"]);
	}

	function testBadString() {
		assertErrors(program(["        DC    ''"]), ["3:15"]); // 1 文字以上
		assertErrors(program(["        DC    'AB"]), ["3:15"]); // 閉じていない
	}

	// --- リテラル ---

	function testLiteralKinds() {
		// LD GR1,=10 / LD GR2,=#FFFF / LD GR3,='A' の後に、リテラルが現れた順に並ぶ（0x0016〜）
		assertWords(program(["        LD    GR1,=10", "        LD    GR2,=#FFFF", "        LD    GR3,='A'"]), 0x10,
			[0x1010, 0x0016, 0x1020, 0x0017, 0x1030, 0x0018, 0x000A, 0xFFFF, 0x0041]);
	}

	/** リテラルに書けるのは、10 進定数、16 進定数、文字定数だけ（全体の仕様 2.2.5 節）。 **/
	function testBadLiteral() {
		assertErrors(program(["        LD    GR1,=FOO", "FOO     DC    1"]), ["3:19"]);
		assertErrors(program(["        LD    GR1,=GR2"]), ["3:19"]);
		assertErrors(program(["        LD    GR1,="]), ["3:19"]); // 問題のある項（=）の先頭
	}

	/**
		回帰テスト: `=` だけのリテラルのエラーは、`=` の列を指し、1 つだけ出る（docs/design/basic/casl2x.md 4 章の「問題のある項の先頭」）。
		前は `=` の次の列（空の項）を指していた。オペランドの位置、後ろに続く項、タブによらない。
	**/
	function testEmptyLiteralColumn() {
		assertErrors(program(["        LD    GR1,="]), ["3:19"]);
		assertErrors(program(["        LD    GR1,=,GR2"]), ["3:19"]);
		assertErrors(program(["        LD    GR1,= コメント"]), ["3:19"]);
		assertErrors(program(["        JUMP  ="]), ["3:15"]);
		assertErrors(program(["        PUSH  =,GR1"]), ["3:15"]);
		assertErrors(program(["\tLD\tGR1,="]), ["3:9"]);
		assertErrors(program(["        LD    GR1,=", "        LD    GR2,="]), ["3:19", "4:19"]);
	}

	// --- 列の数え方 ---

	/** 列は Unicode の符号位置で数える。BMP の外の文字も 1 文字（docs/design/basic/casl2x.md 4 章）。 **/
	function testColumnCountsCodePoints() {
		// 'X' の中の絵文字のエラー（15 列）と、その後ろの #12 のエラー（19 列。UTF-16 なら 20 列になる）
		assertErrors(program(["        DC    '😀',#12"]), ["3:15", "3:19"]);
	}

	function testEmptyOperand() {
		assertErrors(program(["        LD    GR1,,GR2"]), ["3:19"]);
	}

	function testMissingOpcode() {
		final r = CaslRig.build(program(["LONELY"]));
		Assert.same(["3"], [for (e in r.errors) '${e.line}']);
	}
}
