import CaslRig.assertErrorLines;
import CaslRig.assertErrors;
import CaslRig.assertWords;
import CaslRig.build;
import CaslRig.labelAddress;
import CaslRig.messages;
import CaslRig.program;
import casl2x.Casl2x;
import utest.Assert;
import utest.Test;

/**
	ユーザー定義のマクロ（`MACRO`〜`END`）のテスト。`Casl2x.build` と `Casl2x.assemble` を通して確かめる。

	期待値の基準:
	- CASL II/X 仕様 1.7 節（マクロの定義、細部、呼び出し、標準のマクロファイル、`IN` / `OUT`）
	- CASL II/X 仕様 2.3 節（マクロのイメージのコメント）、3.3 節（`macro` と `expansion` の記録）
	- docs/design/basic/casl2x.md 4 章（展開した命令のエラーは呼び出しの行とその行の項を指す）

	`program` の行: 1 `MAIN START`、2 `ORG 16`、3 から本体。本体は `0x0010` から置く。
	マクロの定義をファイルの先頭に置いたときは、その行数だけ後ろにずれる。
**/
class CaslMacroTest extends Test {
	/** 仕様 1.7 節の例 `SAVE2`。 **/
	static final SAVE2 = [
		"SAVE2   MACRO &A,&B",
		"        PUSH  0,GR1",
		"        PUSH  0,GR2",
		"        LAD   GR1,&A",
		"        LAD   GR2,&B",
		"        END"
	];

	static function withMacros(macros:Array<String>, body:Array<String>):String {
		return macros.join("\n") + "\n" + program(body);
	}

	// --- 展開 ---

	/** 仮引数を実引数に置き換える。リテラルの実引数は、呼び出したプログラムのリテラルになる（`END` の直前）。 **/
	function testSave2() {
		final text = withMacros(SAVE2, ["        SAVE2 BUF,=10", "        RET", "BUF     DS    1"]);
		// 0x10〜0x17 が展開、RET が 0x18、BUF が 0x19、リテラルが 0x1A
		assertWords(text, 0x10, [0x7001, 0, 0x7002, 0, 0x1210, 0x0019, 0x1220, 0x001A, 0x8100]);
		assertWords(text, 0x1A, [0x000A]);
	}

	/** 呼び出しに付けたラベルは、展開した最初の命令を指す。 **/
	function testCallLabel() {
		final text = withMacros(SAVE2, ["        NOP", "S       SAVE2 1,2", "        RET"]);
		Assert.equals(0x11, labelAddress(text, "MAIN", "S"));
	}

	/** 仮引数のないマクロ。本体の注釈行は展開に含めない。 **/
	function testNoParamsAndComment() {
		final text = withMacros([
			"TWO     MACRO",
			"; 注釈",
			"        NOP",
			"        ; 注釈",
			"        RET",
			"        END"
		], ["        TWO", "        HLT"]);
		assertWords(text, 0x10, [0x0000, 0x8100, 0xA300]);
	}

	/** 実引数は、仮引数とちょうど同じオペランドの位置に入る。GR の名前も、指標レジスタの位置にも書ける。 **/
	function testRegisterArgs() {
		final text = withMacros(["LOADX   MACRO &R,&X", "        LD    &R,#1234,&X", "        END"], ["        LOADX GR3,GR5"]);
		assertWords(text, 0x10, [0x1035, 0x1234]);
	}

	/** 文字定数のリテラルの中のコンマでは、実引数を区切らない。 **/
	function testCommaInLiteralArg() {
		final text = withMacros(["LIT     MACRO &V", "        LAD   GR1,&V", "        END"], ["        LIT   ='A,B'", "        RET"]);
		// LAD が 0x10〜0x11、RET が 0x12、リテラルが 0x13〜0x15
		assertWords(text, 0x10, [0x1210, 0x0013, 0x8100, 0x41, 0x2C, 0x42]);
	}

	/** 同じマクロを何回呼んでもよい。マクロ名と同じ名前のラベルがあってもよい（マクロ名は命令コードの位置でだけ読む）。 **/
	function testCallTwiceAndSameNameLabel() {
		final text = withMacros(["INC     MACRO &R", "        LAD   &R,1,&R", "        END"],
			["        INC   GR1", "        INC   GR2", "        LAD   GR3,INC", "INC     RET"]);
		assertWords(text, 0x10, [0x1211, 0x0001, 0x1222, 0x0001, 0x1230, 0x0016, 0x8100]);
	}

	/** マクロの定義は、プログラムの間にもファイルの終わりにも書ける。定義した後のプログラムで使える。 **/
	function testDefinitionBetweenPrograms() {
		final text = program(["        RET"]) + "TWO     MACRO\n        NOP\n        NOP\n        END\nSUB     START\n        TWO\n        RET\n        END\n";
		assertWords(text, 0x11, [0x0000, 0x0000, 0x8100]);
	}

	/** 段階 4 では `IN` / `OUT` は特別な名前でなく、ソースファイルで同じ名前のマクロを定義してよい。 **/
	function testDefineInOut() {
		final text = withMacros([
			"IN      MACRO &B",
			"        LAD   GR1,&B",
			"        END",
			"OUT     MACRO",
			"        NOP",
			"        END"
		], ["        IN    7", "        OUT"]);
		assertWords(text, 0x10, [0x1210, 0x0007, 0x0000]);
	}

	// --- イメージと CXO ---

	/** 元の行を 1 行のコメントに、展開した各命令の第 1 ワードに `番地: 展開した命令 (マクロ名)` を付ける（仕様 2.3 節）。 **/
	function testImageComments() {
		final r = build(withMacros(SAVE2, ["S       SAVE2 BUF,=10", "        RET", "BUF     DS    1"]));
		final image = r.image;
		Assert.notNull(image, messages(r));
		if (image == null) {
			return;
		}
		// 番地の飛ぶところの `@番地` の行は、ここでは見ない
		final lines = image.split("\n").filter(l -> !StringTools.startsWith(l, "@"));
		final call = lines.indexOf("// S       SAVE2 BUF,=10");
		Assert.isTrue(call >= 0, image);
		Assert.same([
			"// S       SAVE2 BUF,=10",
			"7001 // 0010: PUSH 0,GR1 (SAVE2)",
			"0000",
			"7002 // 0012: PUSH 0,GR2 (SAVE2)",
			"0000",
			"1210 // 0014: LAD GR1,BUF (SAVE2)",
			"0019",
			"1220 // 0016: LAD GR2,=10 (SAVE2)",
			"001A"
		], lines.slice(call, call + 9));
		Assert.isTrue(lines.contains("000A // 001A: =10"), image);
		// マクロの定義の行は書かない
		Assert.isFalse(image.indexOf("MACRO") >= 0, image);
	}

	/** `macro` の記録は元の行、`expansion` の記録は置き換えた後の命令とマクロ名（仕様 3.3 節）。 **/
	function testCxoStatements() {
		final r = Casl2x.assemble({name: "m.cas", text: withMacros(SAVE2, ["        SAVE2 BUF,=10", "BUF     DS    1"])});
		final o = r.object;
		Assert.notNull(o, [for (e in r.errors) e.message].join(" / "));
		if (o == null) {
			return;
		}
		final program:Any = Reflect.field(haxe.Json.parse(o), "programs")[0];
		final statements:Array<Any> = Reflect.field(program, "statements");
		final shown:Array<String> = [];
		for (st in statements) {
			final kind:String = Reflect.field(st, "kind");
			if (kind == "macro" || kind == "expansion") {
				shown.push('$kind:${Reflect.field(st, "line")}:${Reflect.field(st, "at")}:${Reflect.field(st, "text")}:${Reflect.field(st, "macro")}');
			}
		}
		Assert.same([
			"macro:9:16:        SAVE2 BUF,=10:null",
			"expansion:9:16:PUSH 0,GR1:SAVE2",
			"expansion:9:18:PUSH 0,GR2:SAVE2",
			"expansion:9:20:LAD GR1,BUF:SAVE2",
			"expansion:9:22:LAD GR2,=10:SAVE2"
		], shown);
	}

	/** 行の表で、展開した命令は呼び出しの行を指す（基本設計 3 章）。 **/
	function testLinesPointToCall() {
		final r = build(withMacros(SAVE2, ["        SAVE2 1,2", "        RET"]));
		Assert.same(["0010:9", "0012:9", "0014:9", "0016:9", "0018:10"], [for (l in r.lines) '${StringTools.hex(l.address, 4)}:${l.line}']);
	}

	// --- 呼び出しのエラー ---

	/** 実引数の数が違えばエラー。少なければ命令コード、多ければ余分な実引数を指す。 **/
	function testArgCount() {
		assertErrors(withMacros(SAVE2, ["        SAVE2 BUF"]), ["9:9"]);
		assertErrors(withMacros(SAVE2, ["        SAVE2 1,2,3"]), ["9:19"]);
		assertErrors(withMacros(SAVE2, ["        SAVE2"]), ["9:9"]);
	}

	/** 使う行より前に定義する。後で定義したマクロを使うとエラー。 **/
	function testUseBeforeDefinition() {
		assertErrorLines(program(["        TWO", "        RET"]) + "TWO     MACRO\n        NOP\n        END\n", [3]);
	}

	/** マクロは、それを定義したファイルの中でだけ使える。 **/
	function testOtherFile() {
		final r = Casl2x.build([
			{name: "a.cas", text: program(["        RET"])},
			{name: "b.cas", text: "TWO     MACRO\n        NOP\n        END\n"},
			{name: "c.cas", text: "SUB     START\n        TWO\n        END\n"}
		]);
		Assert.same(["c.cas:2"], [for (e in r.errors) '${e.file}:${e.line}'], messages(r));
		Assert.isNull(r.image);
	}

	/** 置き換えた後の命令として正しくなければエラー。呼び出しの行の、その実引数を指す。 **/
	function testBadArgument() {
		// GR8 はラベルなので、LD &R,#1234 の r の位置に書けない
		assertErrors(withMacros(["LOADR   MACRO &R", "        LD    &R,#1234", "        END"], ["        LOADR GR8"]), ["6:15"]);
		// x に GR0 は書けない
		assertErrors(withMacros(["LOADX   MACRO &R,&X", "        LD    &R,#1234,&X", "        END"], ["        LOADX GR1,GR0"]), ["6:19"]);
	}

	/**
		展開した命令のリテラルに書けない文字があれば、呼び出しの行で報告し、本体のどの行かを文に添える
		（docs/design/basic/casl2x.md 4 章、5.6 節）。本体に書いたリテラルは呼び出しの命令コード、実引数のリテラルはその実引数を指す。
	**/
	function testLiteralCharErrorInExpansion() {
		final inBody = withMacros([
			"LOADC   MACRO",
			"        LD    GR1,#0000",
			"        LAD   GR1,='¥'",
			"        END"
		], ["        LOADC"]);
		assertErrors(inBody, ["7:9"]);
		assertMessageHasBodyLine(inBody, "LOADC", 2);
		final inArg = withMacros(["LOADA   MACRO &A", "        LAD   GR1,&A", "        END"], ["        LOADA ='¥'"]);
		assertErrors(inArg, ["6:15"]);
		assertMessageHasBodyLine(inArg, "LOADA", 1);
	}

	/**
		展開した命令を置いた番地のエラー（前に置いたワードとの重なり、相対番地 65535 超え）も、呼び出しの行で報告し、
		本体のどの行かを文に添える（CASL II/X 仕様 1.7 節「展開した命令のエラー」、1.5 節）。
	**/
	function testPlacementErrorInExpansion() {
		final two = ["TWO     MACRO", "        NOP", "        RET", "        END"];
		// 本体の 1 行目の NOP が、7 行目の NOP（0x10）と重なる
		final overlap = withMacros(two, ["        NOP", "        ORG   16", "        TWO"]);
		assertErrors(overlap, ["9:9"]);
		assertMessageHasBodyLine(overlap, "TWO", 1);
		// 本体の 1 行目の NOP は 0xFFFF に置けるが、2 行目の RET が 65535 を超える
		final overflow = withMacros(two, ["        ORG   #FFFF", "        TWO"]);
		assertErrors(overflow, ["8:9"]);
		assertMessageHasBodyLine(overflow, "TWO", 2);
	}

	/** 本体に書いたリテラルを `END` で置いた番地が前のワードと重なれば、呼び出しの行で報告し、本体のどの行かを添える。 **/
	function testLiteralOverlapInExpansion() {
		// LD GR1,=1 が 0x10〜0x11。ORG 16 で戻るので、END でリテラルを 0x10 に置こうとして重なる
		final text = withMacros(["LDL     MACRO", "        LD    GR1,=1", "        END"], ["        LDL", "        ORG   16"]);
		assertErrors(text, ["6:9"]);
		assertMessageHasBodyLine(text, "LDL", 1);
	}

	static function assertMessageHasBodyLine(text:String, name:String, n:Int, ?pos:haxe.PosInfos):Void {
		final r = build(text);
		final suffix = '（マクロ $name の本体の $n 行目）';
		Assert.isTrue(r.errors.length > 0 && StringTools.endsWith(r.errors[0].message, suffix), messages(r), pos);
	}

	/** 仮引数はマクロの本体の中でだけ書ける。 **/
	function testParamOutsideBody() {
		assertErrors(program(["        LAD   GR1,&A"]), ["3:19"]);
	}

	// --- 定義のエラー ---

	/** プログラムの中にマクロの定義は書けない。 **/
	function testDefinitionInsideProgram() {
		assertErrorLines(program(["TWO     MACRO", "        NOP", "        END", "        RET"]), [3]);
	}

	/** 本体には機械語命令だけ。アセンブラ命令とマクロの呼び出しは書けない。 **/
	function testBodyOnlyMachineInstructions() {
		assertErrorLines(withMacros(["BAD     MACRO", "        DC    1", "        END"], ["        RET"]), [2]);
		assertErrorLines(withMacros(["BAD     MACRO", "        ORG   0", "        END"], ["        RET"]), [2]);
		assertErrorLines(withMacros(["BAD     MACRO", "        GLOBAL X", "        END"], ["        RET"]), [2]);
		assertErrorLines(withMacros(["BAD     MACRO", "        RPUSH", "        END"], ["        RET"]), [2]);
		assertErrorLines(withMacros(["BAD     MACRO", "        FOO", "        END"], ["        RET"]), [2]);
		// 定義の途中のマクロ自身も呼べない
		assertErrors(withMacros(["BAD     MACRO", "        BAD", "        END"], ["        RET"]), ["2:9"]);
	}

	/** 本体の行にはラベルを付けられない。 **/
	function testBodyLabel() {
		assertErrors(withMacros(["BAD     MACRO", "L       NOP", "        END"], ["        RET"]), ["2:1"]);
	}

	/** 機械語命令、アセンブラ命令、定義済みのマクロと同じ名前のマクロは定義できない。 **/
	function testNameCollision() {
		assertErrorLines(withMacros(["LD      MACRO", "        NOP", "        END"], ["        RET"]), [1]);
		assertErrorLines(withMacros(["DC      MACRO", "        NOP", "        END"], ["        RET"]), [1]);
		assertErrorLines(withMacros(["RPUSH   MACRO", "        NOP", "        END"], ["        RET"]), [1]);
		assertErrorLines(withMacros([
			"TWO     MACRO",
			"        NOP",
			"        END",
			"TWO     MACRO",
			"        RET",
			"        END"
		], ["        RET"]), [4]);
	}

	/** `MACRO` の行にはマクロ名が要る。名前はラベルと同じ規則。 **/
	function testMacroName() {
		assertErrorLines(withMacros(["        MACRO", "        NOP", "        END"], ["        RET"]), [1]);
		assertErrorLines(withMacros(["GR1     MACRO", "        NOP", "        END"], ["        RET"]), [1]);
		assertErrorLines(withMacros(["LONGNAME9 MACRO", "        NOP", "        END"], ["        RET"]), [1]);
	}

	/** 仮引数の名前はラベルと同じ規則。同じ名前の仮引数を 2 つ書くとエラー。仮引数でないオペランドもエラー。 **/
	function testParams() {
		assertErrors(withMacros(["M       MACRO &A,&A", "        LAD   GR1,&A", "        END"], ["        RET"]), ["1:18"]);
		assertErrorLines(withMacros(["M       MACRO &GR1", "        NOP", "        END"], ["        RET"]), [1]);
		assertErrorLines(withMacros(["M       MACRO &a", "        NOP", "        END"], ["        RET"]), [1]);
		assertErrorLines(withMacros(["M       MACRO A", "        NOP", "        END"], ["        RET"]), [1]);
	}

	/** 本体のオペランドに、定義していない仮引数を書くとエラー。 **/
	function testUndefinedParam() {
		assertErrors(withMacros(["M       MACRO &A", "        LAD   GR1,&B", "        END"], ["        RET"]), ["2:19"]);
	}

	/** 本体が空のマクロはエラー。 **/
	function testEmptyBody() {
		assertErrorLines(withMacros(["M       MACRO", "; 注釈だけ", "        END"], ["        RET"]), [1]);
	}

	/** マクロを閉じる `END` にラベルを付けるとエラー。 **/
	function testEndLabel() {
		assertErrors(withMacros(["M       MACRO", "        NOP", "X       END"], ["        RET"]), ["3:1"]);
	}

	/** `END` のないまま `START`、`MACRO`、ファイルの終わりに達したらエラー。 **/
	function testMissingEnd() {
		assertFailsAt("M       MACRO\n        NOP\n" + program(["        RET"]), 3);
		assertFailsAt("M       MACRO\n        NOP\nN       MACRO\n        NOP\n        END\n" + program(["        RET"]), 3);
		final r = build(program(["        RET"]) + "M       MACRO\n        NOP\n");
		Assert.isTrue(r.errors.length > 0, messages(r));
		Assert.isNull(r.image);
	}

	/** マクロの定義だけのファイルも、アセンブラはオブジェクトファイルを出す（仕様 1.1 節）。 **/
	function testDefinitionsOnlyFile() {
		final r = Casl2x.assemble({name: "m.cas", text: SAVE2.join("\n") + "\n"});
		Assert.same([], [for (e in r.errors) '${e.line}:${e.column}']);
		Assert.notNull(r.object);
	}

	static function assertFailsAt(text:String, line:Int, ?pos:haxe.PosInfos):Void {
		final r = build(text);
		Assert.isTrue([for (e in r.errors) e.line].contains(line), messages(r), pos);
		Assert.isNull(r.image, pos);
	}
}
