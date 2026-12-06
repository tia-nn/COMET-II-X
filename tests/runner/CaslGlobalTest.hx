import CaslRig.assertErrorLines;
import CaslRig.assertErrors;
import CaslRig.assertWords;
import CaslRig.build;
import CaslRig.labelAddress;
import CaslRig.messages;
import CaslRig.positions;
import CaslRig.program;
import utest.Assert;
import utest.Test;

/**
	`GLOBAL`（入口名のほかのラベルの公開）のテスト。`Casl2x.build` を通して確かめる。

	期待値の基準:
	- CASL II/X 仕様 1.8 節（`GLOBAL` の書き方、公開名、エラー、プログラムの中の定義が優先する仮置き）
	- CASL II/X 仕様 2.2 節（公開名の連係と重複）、2.3 節（`GLOBAL` の行はイメージに書かない、全ラベルの表）
	- docs/design/detail/casl2x.md 2.2 節（`GLOBAL` の行のラベルも定義する）、4.4 節（エラーの指す行と列）

	`program` の行: 1 `MAIN START`、2 `ORG 16`、3 から本体、最後に `END`。本体は `0x0010` から置く。
**/
class CaslGlobalTest extends Test {
	static inline final SUB_HELPER = "SUB     START\n        GLOBAL HELPER\n        RET\nHELPER  RET\n        END\n";

	// --- 連係 ---

	/** 公開した命令のラベルを、ほかのプログラムから参照できる。指すのはそのラベルの番地。 **/
	function testCallGlobalLabel() {
		final text = program(["        CALL  HELPER", "        RET"]) + SUB_HELPER;
		// MAIN は 0x0000〜0x0012。SUB は 0x0013 から（RET が 0x0013、HELPER が 0x0014）
		assertWords(text, 0x10, [0x8000, 0x0014, 0x8100, 0x8100, 0x8100]);
	}

	/** データのラベルも公開できる。`DC` に書いた公開名も連係する。 **/
	function testDataLabel() {
		final sub = "SUB     START\n        GLOBAL X\n        RET\nX       DC    7\n        END\n";
		assertWords(program(["        LD    GR1,X", "        RET"]) + sub, 0x10, [0x1010, 0x0014, 0x8100, 0x8100, 0x0007]);
		assertWords(program(["        DC    X"]) + sub, 0x10, [0x0012, 0x8100, 0x0007]);
	}

	/** 1 行に並べても、何行に分けても、定義の前に書いても後に書いてもよい。 **/
	function testPlacementOfGlobal() {
		final expected = [0x0012, 0x0013, 0x8100, 0x8100];
		final main = program(["        DC    A,B"]);
		assertWords(main + "SUB     START\n        GLOBAL A,B\nA       RET\nB       RET\n        END\n", 0x10, expected);
		assertWords(main + "SUB     START\nA       RET\n        GLOBAL A\nB       RET\n        GLOBAL B\n        END\n", 0x10, expected);
		assertWords(main + "SUB     START\n        GLOBAL B\nA       RET\nB       RET\n        GLOBAL A\n        END\n", 0x10, expected);
	}

	/** 最初のプログラムの中で公開したラベルも、後のプログラムから参照できる。 **/
	function testGlobalInFirstProgram() {
		final text = program(["        GLOBAL DATA", "        RET", "DATA    DC    3"]) + "SUB     START\n        LD    GR1,DATA\n        RET\n        END\n";
		// MAIN: RET 0x0010、DATA 0x0011。SUB は 0x0012 から
		assertWords(text, 0x12, [0x1010, 0x0011, 0x8100]);
	}

	/** 公開したラベルも、定義したプログラムの中のラベルとしてラベルの表に入る。 **/
	function testLabelTable() {
		Assert.equals(0x14, labelAddress(program(["        CALL  HELPER", "        RET"]) + SUB_HELPER, "SUB", "HELPER"));
	}

	/** プログラムの中で定義したラベルが、ほかのプログラムの公開名と同じなら、中の定義を使う（1.8 節の仮置き）。 **/
	function testLocalLabelWins() {
		final text = program(["        LAD   GR1,HELPER", "HELPER  DC    1"]) + SUB_HELPER;
		assertWords(text, 0x10, [0x1210, 0x0012]);
	}

	// --- ワードと番地 ---

	/** `GLOBAL` はワードを置かず、番地も進めない。 **/
	function testNoWord() {
		final text = program(["        GLOBAL X", "X       RET", "        RET"]);
		assertWords(text, 0x10, [0x8100, 0x8100]);
		Assert.equals(0x10, labelAddress(text, "MAIN", "X"));
	}

	/**
		実行開始番地を書かなかったとき、`START` の次の `GLOBAL` の行は数えず、その次の行を見る（CASL II/X 仕様 1.8 節）。
		MAIN は 0x0000〜0x0012 なので、SUB は 0x0013 から。
	**/
	function testEntryAfterGlobal() {
		final main = program(["        CALL  SUB", "        RET"]);
		// GLOBAL の次が DS なら、DS の行の番地（相対 0）
		final ds = main + "SUB     START\n        GLOBAL H\n        DS    2\nH       RET\n        END\n";
		assertWords(ds, 0x10, [0x8000, 0x0013]);
		Assert.equals(0x13, labelAddress(ds, "SUB", "SUB"));
		// GLOBAL の次が ORG なら、ORG で指定した番地（相対 4）
		final org = main + "SUB     START\n        GLOBAL H\n        ORG   4\nH       RET\n        END\n";
		assertWords(org, 0x10, [0x8000, 0x0017]);
		Assert.equals(0x17, labelAddress(org, "SUB", "SUB"));
		// GLOBAL の行が続いても、すべて飛ばす
		final twice = main + "SUB     START\n        GLOBAL H\n        GLOBAL I\n        ORG   4\nH       RET\nI       RET\n        END\n";
		assertWords(twice, 0x10, [0x8000, 0x0017]);
		// GLOBAL の後に END が来れば、空のプログラムと同じく相対 0
		Assert.equals(0x13, labelAddress(main + "SUB     START\n        GLOBAL SUB\n        END\n", "SUB", "SUB"));
	}

	/** `GLOBAL` の行は、イメージに書かない（CASL II/X 仕様 2.3 節）。 **/
	function testNotInImage() {
		final r = build(program(["        GLOBAL X", "X       RET"]));
		Assert.same([], positions(r), messages(r));
		final image = r.image;
		Assert.notNull(image);
		if (image != null) {
			Assert.equals(-1, image.indexOf("GLOBAL"), image);
		}
	}

	// --- 入口名と重ねて書いたとき ---

	/** 入口名を書いてもよい。指すのは実行開始番地のまま。 **/
	function testEntryNameInGlobal() {
		final text = program(["        CALL  SUB"]) + "SUB     START E\n        GLOBAL SUB\n        DS    2\nE       RET\n        END\n";
		assertWords(text, 0x10, [0x8000, 0x0014]);
	}

	/** 同じラベルを 2 回以上書いてもよい（同じ行でも、別の行でも）。 **/
	function testSameNameTwice() {
		final expected = [0x8000, 0x0014, 0x8100, 0x8100, 0x8100];
		final main = program(["        CALL  HELPER", "        RET"]);
		assertWords(main + "SUB     START\n        GLOBAL HELPER,HELPER\n        RET\nHELPER  RET\n        END\n", 0x10, expected);
		assertWords(main + "SUB     START\n        GLOBAL HELPER\n        RET\nHELPER  RET\n        GLOBAL HELPER\n        END\n", 0x10, expected);
	}

	// --- アセンブルのエラー ---

	/** プログラムの中で定義していないラベルはエラー（その項の行と列。同じ名前は最初の 1 つだけ）。 **/
	function testUndefinedLabel() {
		assertErrors(program(["        GLOBAL NOPE", "        RET"]), ["3:16"]);
		assertErrors(program(["        GLOBAL X,NOPE", "X       RET"]), ["3:18"]);
		assertErrors(program(["        GLOBAL NOPE,NOPE", "        GLOBAL NOPE", "        RET"]), ["3:16"]);
	}

	/** ほかのプログラムで定義したラベルは公開できない。 **/
	function testLabelOfOtherProgram() {
		final text = program(["X       RET"]) + "SUB     START\n        GLOBAL X\n        RET\n        END\n";
		assertErrors(text, ["6:16"]);
	}

	/** `GLOBAL` の行にラベルを付けるとエラー。ラベルは定義されるので、参照する行のエラーは連鎖しない（設計書 2.2 節）。 **/
	function testLabelOnGlobal() {
		assertErrors(program(["G       GLOBAL X", "X       JUMP  G"]), ["3:1"]);
	}

	/** オペランドはラベルだけ。GR の名前、数、文字定数、リテラルはエラー。 **/
	function testOperandMustBeLabel() {
		assertErrors(program(["        GLOBAL GR1", "        RET"]), ["3:16"]);
		assertErrors(program(["        GLOBAL 5", "        RET"]), ["3:16"]);
		assertErrors(program(["        GLOBAL #0010", "        RET"]), ["3:16"]);
		assertErrors(program(["        GLOBAL 'A'", "        RET"]), ["3:16"]);
		assertErrors(program(["        GLOBAL =1", "        RET"]), ["3:16"]);
		assertErrors(program(["        GLOBAL X,GR2", "X       RET"]), ["3:18"]);
	}

	/** オペランドのない `GLOBAL` はエラー。 **/
	function testNoOperand() {
		assertErrorLines(program(["        GLOBAL", "        RET"]), [3]);
	}

	/** `START`〜`END` の外には書けない。 **/
	function testOutsideProgram() {
		assertErrorLines("        GLOBAL MAIN\n" + program(["        RET"]), [1]);
	}

	// --- 公開名の重複（2.2 節。後から入れようとしたほうを指す） ---

	/** 2 つのプログラムが同じ名前を `GLOBAL` で公開したらエラー（後のプログラムの `GLOBAL` の項）。 **/
	function testDuplicateGlobals() {
		final text = program(["        GLOBAL X", "X       RET"]) + "SUB     START\n        GLOBAL X\nX       RET\n        END\n";
		assertErrors(text, ["7:16"]);
	}

	/** 前のプログラムの入口名と同じ名前を `GLOBAL` で公開したらエラー（その `GLOBAL` の項）。 **/
	function testGlobalCollidesWithEarlierEntry() {
		final text = program(["        RET"]) + "SUB     START\n        GLOBAL MAIN\nMAIN    RET\n        END\n";
		assertErrors(text, ["6:16"]);
	}

	/** 前のプログラムが `GLOBAL` で公開した名前と同じ入口名があればエラー（後のプログラムの `START` の行）。 **/
	function testEntryCollidesWithEarlierGlobal() {
		final text = program(["        GLOBAL SUB", "SUB     RET"]) + "SUB     START\n        RET\n        END\n";
		assertErrorLines(text, [6]);
	}
}
