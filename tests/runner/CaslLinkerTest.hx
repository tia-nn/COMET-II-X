import CaslRig.assertErrorLines;
import CaslRig.assertErrors;
import CaslRig.assertWords;
import CaslRig.labelAddress;
import CaslRig.program;
import casl2x.Casl2x;
import utest.Assert;
import utest.Test;

/**
	リンク（段階 4a では 1 つのファイルの中のプログラムを並べて連係する）のテスト。`Casl2x.build` を通して確かめる。

	期待値の基準:
	- CASL II/X 仕様 1.1 節（段階 4a はファイル 1 つ。ほかのファイルは参照できない）、1.8 節（ラベルの有効範囲、入口名）
	- CASL II/X 仕様 2.1 節（書いた順に `0x0000` から間を空けずに並べる、実行開始番地 `0x0010`、`0xE000` 以上はエラー、補正）、
	  2.2 節（連係、入口名の重複）
	- docs/design/basic/casl2x.md 1 章（ソースの数のエラー）、4.4 節（リンクのエラーの行、エラーの並び）
**/
class CaslLinkerTest extends Test {
	/** 2 つ目のプログラムは 1 つ目の直後。中のラベルは先頭の番地で補正し、入口名は連係する。 **/
	function testTwoPrograms() {
		final text = program(["        CALL  SUB", "        RET"]) + "SUB     START\n        LD    GR1,X\n        RET\nX       DC    5\n        END\n";
		// MAIN は 0x0000〜0x0012（大きさ 0x13）。SUB は 0x0013 から
		assertWords(text, 0x10, [0x8000, 0x0013, 0x8100, 0x1010, 0x0016, 0x8100, 0x0005]);
	}

	/** 入口名は、そのプログラムの実行開始番地を指す。 **/
	function testExternalPointsToEntry() {
		final text = program(["        CALL  SUB"]) + "SUB     START E\n        DS    2\nE       RET\n        END\n";
		assertWords(text, 0x10, [0x8000, 0x0012 + 2]);
	}

	/** `DC` に書いた入口名も連係する。 **/
	function testExternalInDc() {
		final text = program(["        DC    SUB,MAIN"]) + "SUB     START\n        RET\n        END\n";
		assertWords(text, 0x10, [0x0012, 0x0010]);
	}

	/** プログラムの中のラベルは、ほかのプログラムからは見えない。 **/
	function testLabelsAreLocal() {
		final text = program(["        JUMP  X"]) + "SUB     START\nX       RET\n        END\n";
		assertErrors(text, ["3:15"]);
	}

	/** プログラムの中のラベルが、ほかのプログラムの入口名と同じなら、中の定義を使う（CASL II/X 仕様 1.8 節の仮置き）。 **/
	function testLocalLabelWins() {
		final text = program(["        LAD   GR1,SUB", "SUB     DC    1"]) + "SUB     START\n        RET\n        END\n";
		assertWords(text, 0x10, [0x1210, 0x0012]);
	}

	/** 連係できないラベルは、参照ごとにエラー（参照した行と項）。 **/
	function testUndefinedExternal() {
		assertErrors(program(["        JUMP  NOWHERE", "        CALL  NOWHERE,GR1", "        DC    1,NOWHERE"]), ["3:15", "4:15", "5:17"]);
	}

	/** 同じ入口名が 2 つあればエラー（後に現れた `START` の行）。 **/
	function testDuplicateEntryName() {
		final text = program(["        RET"]) + "SUB     START\n        RET\n        END\nSUB     START\n        RET\n        END\n";
		assertErrorLines(text, [8]);
	}

	// --- 実行開始番地 ---

	/** 最初のプログラムの実行開始番地は `0x0010`。違えば、最初のプログラムの `START` の行。 **/
	function testFirstEntryMustBe0010() {
		assertErrorLines("MAIN    START\n        RET\n        END\n", [1]);
		assertErrorLines("MAIN    START\n        DS    16\n        RET\n        END\n", [1]);
		assertErrorLines("MAIN    START\n        ORG   17\n        RET\n        END\n", [1]);
		Assert.equals(0x10, labelAddress("MAIN    START BEGIN\n        DS    16\nBEGIN   RET\n        END\n", "MAIN", "MAIN"));
	}

	/** 2 つ目以降のプログラムの実行開始番地は検査しない。 **/
	function testOnlyFirstEntryChecked() {
		Assert.equals(0x11, labelAddress(program(["        RET"]) + "SUB     START\n        RET\n        END\n", "SUB", "SUB"));
	}

	// --- 装置の領域 ---

	/** `0xDFFF` まではよい。`0xE000` 以上に置くか確保すればエラー（そのプログラムの `START` の行）。 **/
	function testDeviceArea() {
		assertWords(program(["        DS    57328"]), 0x10, []); // 0x0010 + 57328 = 0xE000 ちょうど
		assertErrorLines(program(["        DS    57329"]), [1]);
		assertWords(program(["        ORG   #DFFF", "        DC    1"]), 0xDFFF, [1]);
		assertErrorLines(program(["        ORG   #E000", "        DC    1"]), [1]);
		assertErrorLines(program(["        ORG   #DFFF", "        LAD   GR1,1"]), [1]);
	}

	/** 2 つ目のプログラムがかかったら、2 つ目の `START` の行。 **/
	function testDeviceAreaInSecondProgram() {
		final text = program(["        DS    57000"]) + "SUB     START\n        DS    1000\n        END\n";
		assertErrorLines(text, [5]);
	}

	// --- ソースの数 ---

	/** 段階 4a では、2 つ以上なら、どれもアセンブルせずにエラー（2 つ目のファイルの行 0）。 **/
	function testTwoSources() {
		final r = Casl2x.build([
			{name: "a.cas", text: "MAIN    START\n        LD    GR1\n        END\n"},
			{name: "b.cas", text: program(["        RET"])}
		]);
		Assert.same(["b.cas:0"], [for (e in r.errors) '${e.file}:${e.line}']);
		Assert.isNull(r.image);
		Assert.same([], r.labels);
		Assert.same([], r.lines);
	}

	function testNoSources() {
		final r = Casl2x.build([]);
		Assert.same([":0:0"], [for (e in r.errors) '${e.file}:${e.line}:${e.column}']);
		Assert.isNull(r.image);
	}

	// --- エラーの並び ---

	/** ファイル、行、列の順。見つけた順（アセンブル、リンク）ではない。ファイル名も付く。 **/
	function testErrorOrder() {
		final r = CaslRig.build(program([
			"        JUMP  NOWHERE",
			"        NOP",
			"        LD    GR1",
			"        DC    #1,#2"
		]));
		Assert.same(["3:15", "5:9", "6:15", "6:18"], CaslRig.positions(r));
		for (e in r.errors) {
			Assert.equals(CaslRig.FILE, e.file);
			Assert.isTrue(e.message.length > 0);
		}
	}
}
