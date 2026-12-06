import CaslRig.assertErrorLines;
import CaslRig.assertErrors;
import CaslRig.assertWords;
import CaslRig.labelAddress;
import CaslRig.program;
import casl2x.Casl2x;
import utest.Assert;
import utest.Test;

/**
	CASL II/X のアセンブル（プログラムの中の処理）のテスト。`Casl2x.build` を通して確かめる。

	期待値の基準:
	- CASL II/X 仕様 1.3 節（`ORG` と `DS` の範囲）、1.4 節（`LDC` / `STC`）、1.5 節（`ORG`、重なり、大きさ）、
	  1.6 節（リテラル）、1.7 節（マクロ）、1.8 節（プログラムとラベル、実行開始番地）
	- 全体の仕様 2.2.2 節、2.2.3 節（`START`、`END`、`DS`、`DC` の書き方）
	- docs/design/detail/casl2x.md 2.2 節（エラーからの続け方）、2.3 節（アセンブルのエラーがあれば 0x0010 の検査を飛ばす）、4.4 節（エラーの行と列）

	`program` の本体は 3 行目から（1 行目が START、2 行目が `ORG 16`）。番地は 0x0010 から。
**/
class CaslAssemblerTest extends Test {
	// --- adr ---

	/** 数はそのまま、ラベルはその番地（最初のプログラムの先頭は 0x0000）。 **/
	function testAdrNumberAndLabel() {
		assertWords(program(["        LAD   GR1,#1234", "L       JUMP  L", "        LAD   GR2,-1,GR3"]), 0x10,
			[0x1210, 0x1234, 0x6400, 0x0012, 0x1223, 0xFFFF]);
	}

	// --- ORG ---

	/** `ORG` は前にも後ろにも番地を置き直せる。`ORG` に付けたラベルは指定した番地を指す。 **/
	function testOrg() {
		final text = program([
			"        LAD   GR1,L",
			"L       ORG   40",
			"        DC    9",
			"        ORG   #0014",
			"        DC    8"
		]);
		assertWords(text, 0x10, [0x1210, 0x0028]);
		assertWords(text, 0x14, [0x0008]);
		assertWords(text, 0x28, [0x0009]);
	}

	/** すでに置いた番地や `DS` で確保した番地に置くとエラー。隙間をちょうど埋めるのはよい。 **/
	function testOrgOverlap() {
		assertErrorLines(program(["        DC    1,2", "        ORG   17", "        DC    3"]), [5]);
		assertErrorLines(program(["        DS    4", "        ORG   18", "        DC    1"]), [5]);
		assertErrorLines(program(["        DC    1", "        ORG   16", "        DS    1"]), [5]);
		assertWords(program([
			"        DC    1",
			"        ORG   18",
			"        DC    3",
			"        ORG   17",
			"        DC    2"
		]), 0x10, [1, 2, 3]);
	}

	/** 相対番地は 0〜65535。10 進定数でも下位 16 ビットは取らない。ラベルや GR は書けない。 **/
	function testOrgRange() {
		assertErrors(program(["        ORG   -1"]), ["3:15"]);
		assertErrors(program(["        ORG   70000"]), ["3:15"]);
		assertErrors(program(["        ORG   65536"]), ["3:15"]);
		assertErrors(program(["        ORG   L", "L       NOP"]), ["3:15"]);
		assertErrors(program(["        ORG   GR1"]), ["3:15"]);
		assertErrors(program(["        ORG"]), ["3:9"]);
		assertWords(program(["        ORG   65535"]), 0x10, []); // ワードを置かなければ、番地は大きくてもよい
	}

	// --- DS ---

	/** `DS 0` のラベルは次の番地を指す。`DS n` は n 番地を空ける。 **/
	function testDs() {
		assertWords(program([
			"        LAD   GR1,A",
			"        LAD   GR2,B",
			"A       DS    0",
			"B       DS    3",
			"C       DC    C"
		]), 0x10, [0x1210, 0x0014, 0x1220, 0x0014]);
		assertWords(program(["        DS    3", "C       DC    C"]), 0x13, [0x0013]);
	}

	/** 語数は 10 進定数で、0 以上。 **/
	function testDsErrors() {
		assertErrors(program(["        DS    -1"]), ["3:15"]);
		assertErrors(program(["        DS    #0003"]), ["3:15"]);
		assertErrors(program(["        DS    L", "L       NOP"]), ["3:15"]);
		assertErrors(program(["        DS"]), ["3:9"]);
	}

	// --- DC ---

	function testDcLabelAndErrors() {
		assertWords(program(["L       DC    L,'A',#0001,2"]), 0x10, [0x0010, 0x0041, 0x0001, 0x0002]);
		assertErrors(program(["        DC    =1"]), ["3:15"]);
		assertErrors(program(["        DC    1,GR1"]), ["3:17"]);
		assertErrors(program(["        DC"]), ["3:9"]);
	}

	// --- リテラル ---

	/** `END` の直前に、現れた順に置く。同じ値でもまとめない（CASL II/X 仕様 1.6 節）。 **/
	function testLiteralsAtEnd() {
		assertWords(program(["        LD    GR1,=1", "        LD    GR2,=1", "        RET"]), 0x10, [0x1010, 0x0015, 0x1020, 0x0016, 0x8100, 0x0001, 0x0001]);
	}

	/** `ORG` を使ったプログラムでは、`END` に達したときの番地から置く。 **/
	function testLiteralsAfterOrg() {
		final text = program([
			"        ORG   40",
			"        DC    1",
			"        ORG   16",
			"        LD    GR1,=7"
		]);
		assertWords(text, 0x10, [0x1010, 0x0012, 0x0007]);
		assertWords(text, 0x28, [0x0001]);
	}

	/** そこが前に置いたワードと重なればエラー（リテラルを書いた行）。 **/
	function testLiteralOverlap() {
		assertErrors(program([
			"        ORG   18",
			"        DC    1",
			"        ORG   16",
			"        LD    GR1,=7"
		]), ["6:19"]);
	}

	// --- 実行開始番地と入口名 ---

	/** 書かなければ `START` の次の行の番地。次の行が `ORG` ならその番地、`DS` ならその領域の先頭。 **/
	function testImplicitEntry() {
		final base = 0x11; // program([RET]) の大きさ
		final main = program(["        RET"]);
		Assert.equals(base, labelAddress(main + "SUB     START\n        DS    3\n        RET\n        END\n", "SUB", "SUB"));
		Assert.equals(base + 5, labelAddress(main + "SUB     START\n        ORG   5\n        RET\n        END\n", "SUB", "SUB"));
		Assert.equals(base, labelAddress(main + "SUB     START\nX       RET\n        END\n", "SUB", "SUB"));
		Assert.equals(base + 2, labelAddress(main + "SUB     START\nX       ORG   2\n        RET\n        END\n", "SUB", "X"));
		Assert.equals(0x10, labelAddress(main, "MAIN", "MAIN"));
	}

	function testExplicitEntry() {
		final main = program(["        RET"]);
		Assert.equals(0x11 + 3, labelAddress(main + "SUB     START E\n        DS    3\nE       RET\n        END\n", "SUB", "SUB"));
	}

	/** 空のプログラムの入口名は、次のプログラムの先頭を指す（大きさ 0）。 **/
	function testEmptyProgram() {
		final text = program(["        RET"]) + "EMPTY   START\n        END\nLAST    START\n        RET\n        END\n";
		Assert.equals(0x11, labelAddress(text, "EMPTY", "EMPTY"));
		Assert.equals(0x11, labelAddress(text, "LAST", "LAST"));
	}

	/** 実行開始番地に書けるのは、そのプログラムの中のラベルだけ。入口名（自分のもほかのも）は書けない。 **/
	function testEntryErrors() {
		final main = program(["        RET"]);
		assertErrors(main + "SUB     START MAIN\n        RET\n        END\n", ["5:15"]);
		assertErrors(main + "SUB     START SUB\n        RET\n        END\n", ["5:15"]);
		assertErrors(main + "SUB     START NOPE\n        RET\n        END\n", ["5:15"]);
		assertErrors(main + "SUB     START GR1\n        RET\n        END\n", ["5:15"]);
	}

	/** 自分の入口名を参照すると、実行開始番地になる。 **/
	function testOwnEntryReference() {
		assertWords(program(["        JUMP  MAIN"]), 0x10, [0x6400, 0x0010]);
	}

	// --- ラベルの二重定義 ---

	function testDuplicateLabel() {
		assertErrors(program(["A       NOP", "A       NOP"]), ["4:1"]);
		assertErrors(program(["A       DS    0", "A       DC    1"]), ["4:1"]);
	}

	/** 入口名と同じ名前をプログラムの中で定義するとエラー。中で定義したラベルの行と列（docs/design/basic/casl2x.md 4 章）。 **/
	function testLabelSameAsEntryName() {
		assertErrors(program(["MAIN    NOP"]), ["3:1"]);
	}

	/** ラベルの有効範囲はプログラムの中。違うプログラムに同じ名前があってよい。 **/
	function testSameLabelInOtherPrograms() {
		final text = program(["X       RET"]) + "SUB     START\nX       RET\n        END\n";
		Assert.equals(0x10, labelAddress(text, "MAIN", "X"));
		Assert.equals(0x11, labelAddress(text, "SUB", "X"));
	}

	// --- START と END ---

	function testStartWithoutLabel() {
		assertErrors("        START\n        ORG   16\n        RET\n        END\n", ["1:9"]);
	}

	function testEndWithLabelOrOperand() {
		assertErrors("MAIN    START\n        ORG   16\n        RET\nX       END\n", ["4:1"]);
		assertErrors("MAIN    START\n        ORG   16\n        RET\n        END   X\n", ["4:15"]);
	}

	function testStatementOutsideProgram() {
		assertErrors("        NOP\n" + program(["        RET"]), ["1:9"]);
		assertErrors(program(["        RET"]) + "        NOP\n", ["5:9"]);
		assertErrors(program(["        RET"]) + "X       NOP\n", ["5:1"]);
		assertErrors(program(["        RET"]) + "        END\n", ["5:9"]);
	}

	/** `START` の中の `START` はエラー。前のプログラムをそこで閉じて続ける。 **/
	function testStartInsideStart() {
		assertErrors("MAIN    START\n        ORG   16\n        RET\nSUB     START\n        RET\n        END\n", ["4:9"]);
	}

	/** `END` のないままファイルが終わったら、そのプログラムの `START` の行（列 0）。中のエラーも報告する。 **/
	function testMissingEnd() {
		assertErrors("MAIN    START\n        ORG   16\n        RET\n", ["1:0"]);
		assertErrors("MAIN    START\n        ORG   16\n        LD    GR1\n", ["1:0", "3:9"]);
	}

	/** `START` が 1 つもなければ、リンクのエラー（行 0、列 0）。アセンブルのエラーではない（CASL II/X 仕様 1.1 節）。 **/
	function testNoProgram() {
		assertErrors("", ["0:0"]);
		assertErrors("; 注釈だけ\n\n", ["0:0"]);
	}

	// --- 相対番地の上限 ---

	/**
		置いたワードか DS の領域が相対番地 65535 を超えるとエラー（CASL II/X 仕様 1.5 節）。
		アセンブルだけで捕まえ、CXO を出さない。指すのは置こうとした行の命令コード、リテラルならそのリテラル（基本設計 4 章）。
	**/
	function testAddressLimit() {
		assertAssembleErrors(["MAIN    START", "        ORG   #FFFF", "        LD    GR1,0", "        END"], ["3:9"]);
		assertAssembleErrors(["MAIN    START", "        ORG   #FFFF", "        DS    2", "        END"], ["3:9"]);
		// 1 つの文につき 1 回だけ
		assertAssembleErrors(["MAIN    START", "        ORG   #FFFE", "        DC    1,2,3,4", "        END"], ["3:9"]);
		// リテラルは END の直前に置くので、そこで超える
		assertAssembleErrors(["MAIN    START", "        ORG   #FFFE", "        LD    GR1,=1", "        END"], ["3:19"]);
		// マクロを展開した命令は、呼び出しの行の命令コード
		assertAssembleErrors(["MAIN    START", "        ORG   #FFFC", "S       RPUSH", "        END"], ["3:9"]);
	}

	/** 相対番地 65535 までなら、アセンブルはエラーにならない（装置の領域にかかるかはリンカが調べる）。 **/
	function testAddressLimitBoundary() {
		assertAssembleErrors(["MAIN    START", "        ORG   #FFFF", "        RET", "        END"], []);
		assertAssembleErrors(["MAIN    START", "        ORG   #FFFE", "        LD    GR1,0", "        END"], []);
		assertAssembleErrors(["MAIN    START", "        DS    65536", "        END"], []);
		assertAssembleErrors(["MAIN    START", "        DS    65537", "        END"], ["2:9"]);
	}

	static function assertAssembleErrors(lines:Array<String>, expected:Array<String>, ?pos:haxe.PosInfos):Void {
		final r = Casl2x.assemble({name: "test.cas", text: lines.join("\n") + "\n"});
		Assert.same(expected, [for (e in r.errors) '${e.line}:${e.column}'], [for (e in r.errors) e.message].join(" / "), pos);
		if (expected.length > 0) {
			Assert.isNull(r.object, pos);
		} else {
			Assert.notNull(r.object, pos);
		}
	}

	// --- マクロ ---

	/** `RPUSH` は `PUSH 0,GR1`〜`PUSH 0,GR7`、`RPOP` は `POP GR7`〜`POP GR1`。ラベルは最初の命令を指す（CASL II/X 仕様 1.7 節）。 **/
	function testRpushRpop() {
		assertWords(program(["        LAD   GR1,S", "S       RPUSH"]), 0x10, [
			0x1210, 0x0012, 0x7001, 0, 0x7002, 0, 0x7003, 0, 0x7004, 0, 0x7005, 0, 0x7006, 0, 0x7007, 0
		]);
		assertWords(program(["        LAD   GR1,P", "P       RPOP"]), 0x10, [0x1210, 0x0012, 0x7170, 0x7160, 0x7150, 0x7140, 0x7130, 0x7120, 0x7110]);
	}

	function testMacroWithOperand() {
		assertErrors(program(["        RPUSH GR1"]), ["3:15"]);
	}

	/** `IN` / `OUT` は段階 5 まで使えない（同じ名前のマクロを定義しなければ。定義したときは CaslMacroTest）。 **/
	function testInOut() {
		assertErrors(program(["        IN    BUF,LEN", "BUF     DS    256", "LEN     DS    1"]), ["3:9"]);
		assertErrors(program(["        OUT   BUF,LEN", "BUF     DS    256", "LEN     DS    1"]), ["3:9"]);
	}

	// --- LDC / STC ---

	/** 制御レジスタの名前は `LDC` / `STC` の第 2 オペランドでだけ読む。ほかではふつうのラベル（CASL II/X 仕様 1.4 節）。 **/
	function testControlRegisterNames() {
		assertWords(program([
			"        LDC   GR1,SP",
			"        STC   GR2,VTB",
			"        LDC   GR3,KSP",
			"        STC   GR7,DSP",
			"        LAD   GR1,SP",
			"SP      DC    0"
		]), 0x10, [0x9010, 0x9121, 0x9032, 0x9173, 0x1210, 0x0016, 0x0000]);
	}

	function testControlRegisterErrors() {
		assertErrors(program(["        LDC   GR1,FOO", "FOO     DC    0"]), ["3:19"]);
		assertErrors(program(["        LDC   GR1,1"]), ["3:19"]);
		assertErrors(program(["        STC   GR1,GR2"]), ["3:19"]);
		assertErrors(program(["        LDC   GR1"]), ["3:9"]);
		assertErrors(program(["        LDC   SP,GR1"]), ["3:15"]);
	}

	// --- エラーからの続け方 ---

	/** エラーのある文でもラベルは定義する。参照する行が連係のエラーにならない（docs/design/detail/casl2x.md 2.2 節）。 **/
	function testLabelDefinedOnErrorLine() {
		assertErrors(program(["X       LD    GR1", "        JUMP  X"]), ["3:9"]);
		assertErrors(program(["X       FOO   GR1", "        JUMP  X"]), ["3:9"]);
		assertErrors(program(["X       DC    #12", "        JUMP  X"]), ["3:15"]);
	}

	/**
		字句の段で報告した項は、後の段で重ねて報告しない（docs/design/detail/casl2x.md 2.1 節）。
		受け付ける項の数を超えた位置の項でも同じ。`;` のない注釈は、書き方の誤った項として 1 回だけ。
	**/
	function testInvalidTermReportedOnce() {
		assertErrors(program(["        RET   comment"]), ["3:15"]);
		assertErrors(program(["        RET   #12"]), ["3:15"]);
		assertErrors(program(["        PUSH  0,GR1,#12"]), ["3:21"]);
		// 書き方の正しい余分な項は、オペランドの形のエラー（docs/design/basic/casl2x.md 5.2 節）
		assertErrors(program(["        RET   X"]), ["3:15"]);
	}

	/** アセンブルのエラーがあっても、連係のエラーも報告する（docs/design/detail/casl2x.md 2.3 節）。 **/
	function testLinkErrorsWithAssemblyErrors() {
		assertErrors(program(["        LD    GR1", "        JUMP  NOWHERE"]), ["3:9", "4:15"]);
	}

	/** アセンブルのエラーがあれば、実行開始番地と装置の領域の検査は飛ばす。 **/
	function testPlacementCheckSkippedOnErrors() {
		assertErrors("MAIN    START\n        LD    GR1\n        END\n", ["2:9"]);
		assertErrors(program(["        DS    60000", "        LD    GR1"]), ["4:9"]);
	}
}
