import CaslRig.messages;
import CaslRig.program;
import casl2x.Casl2x;
import utest.Assert;
import utest.Test;

/**
	`build` と `link` の結果のうち、段階 4b で Web のエディタのために足したもののテスト（docs/design/basic/casl2x.md 1 章）。

	- プログラムの表（`programs`）: リンクで並べた順に、入口名、ファイル、`START` の行、先頭、大きさ（`DS` も含む）、実行開始番地。
	  エラーがあれば空。中身はイメージの先頭のコメントの表（CASL II/X 仕様 2.3 節）と同じ。
	- ラベルの種類（`labels` の `kind`）: 入口名は `entry`、`GLOBAL` で公開したラベルは `global`、ほかは `local`（2 章）。
	- エラーの段（`errors` の `stage`）: 5.5 節のリンクのエラーと CXO として読めないエラーは `link`、ほかは `assemble`（4 章）。

	期待値の基準: docs/design/basic/casl2x.md 1 章、2 章、4 章、5.5 節。CASL II/X 仕様 2.1 節（配置）、2.3 節（プログラムの表）。
**/
class CaslResultTablesTest extends Test {
	/** 1 つ目: MAIN（0x0000〜0x0012。大きさ 0x13）。2 つ目: SUB（DS 2 の後に実行開始。大きさ 3）。 **/
	static final MAIN = program(["        CALL  SUB", "        RET"]);

	static inline final SUB = "SUB     START E\n        DS    2\nE       RET\n        END\n";

	/** 公開したラベルと、公開していないラベルを持つプログラム。 **/
	static inline final LIB = "LIB     START\n        GLOBAL HELPER\n        RET\nHELPER  RET\nLOC     RET\n        END\n";

	/** LIB の公開名を呼ぶ 1 つ目のプログラム。 **/
	static final CALLER = program(["        CALL  HELPER", "        RET"]);

	static function buildTwo(main:String, sub:String):BuildResult {
		return Casl2x.build([{name: "main.cas", text: main}, {name: "sub.cas", text: sub}]);
	}

	static function stages(r:{final errors:Array<casl2x.Diagnostic>;}):Array<String> {
		return [for (e in r.errors) (e.stage : String)];
	}

	static function assemble(name:String, text:String):String {
		final r = Casl2x.assemble({name: name, text: text});
		Assert.same([], r.errors);
		final object = r.object;
		return object != null ? object : "";
	}

	// --- プログラムの表 ---

	/** リンクで並べた順に、ファイル、START の行、先頭、大きさ（DS を含む）、実行開始番地を返す。 **/
	function testProgramsOfTwoFiles() {
		final r = buildTwo(MAIN, SUB);
		Assert.same([], r.errors, messages(r));
		Assert.same([
			{
				name: "MAIN",
				file: "main.cas",
				line: 1,
				base: 0x0000,
				size: 0x13,
				entry: 0x0010
			},
			{
				name: "SUB",
				file: "sub.cas",
				line: 1,
				base: 0x0013,
				size: 3,
				entry: 0x0015
			}
		], r.programs);
	}

	/** 1 つのファイルの 2 つ目のプログラムは、その START の行を指す。 **/
	function testSecondProgramInSameFile() {
		final r = CaslRig.build(MAIN + SUB);
		Assert.same([], r.errors, messages(r));
		Assert.equals(2, r.programs.length);
		Assert.equals(1, r.programs[0].line);
		Assert.equals(6, r.programs[1].line);
		Assert.equals(CaslRig.FILE, r.programs[1].file);
		Assert.equals(0x13, r.programs[1].base);
	}

	/** エラーがあれば、プログラムの表は空。 **/
	function testProgramsEmptyOnError() {
		Assert.same([], buildTwo(MAIN, "SUB     START\n        JUMP  NOWHERE\n        END\n").programs);
		Assert.same([], buildTwo(MAIN, "SUB     START\n        LAD   GR1,#84\n        END\n").programs);
	}

	/** CXO を通した `link` でも、`build` と同じ表になる。 **/
	function testProgramsThroughLink() {
		final linked = Casl2x.link([
			{name: "main.cxo.json", text: assemble("main.cas", MAIN)},
			{name: "sub.cxo.json", text: assemble("sub.cas", SUB)}
		]);
		Assert.same(buildTwo(MAIN, SUB).programs, linked.programs);
	}

	// --- ラベルの種類 ---

	/** 入口名は entry、GLOBAL で公開したラベルは global、ほかは local。 **/
	function testLabelKinds() {
		final r = buildTwo(CALLER, LIB);
		Assert.same([], r.errors, messages(r));
		final kinds = [for (l in r.labels) '${l.program}.${l.name}' => (l.kind : String)];
		Assert.equals("entry", kinds.get("MAIN.MAIN"));
		Assert.equals("entry", kinds.get("LIB.LIB"));
		Assert.equals("global", kinds.get("LIB.HELPER"));
		Assert.equals("local", kinds.get("LIB.LOC"));
	}

	/** 実行開始番地を指定した入口名と、同じ番地のラベル: 入口名だけが entry。 **/
	function testEntryAndLabelAtSameAddress() {
		final r = CaslRig.build("MAIN    START BEGIN\n        DS    16\nBEGIN   RET\n        END\n");
		Assert.same([], r.errors, messages(r));
		final kinds = [for (l in r.labels) l.name => (l.kind : String)];
		Assert.equals("entry", kinds.get("MAIN"));
		Assert.equals("local", kinds.get("BEGIN"));
	}

	/** CXO を通した `link` でも、`build` と同じ種類になる。 **/
	function testLabelKindsThroughLink() {
		final linked = Casl2x.link([
			{name: "main.cxo.json", text: assemble("main.cas", CALLER)},
			{name: "lib.cxo.json", text: assemble("lib.cas", LIB)}
		]);
		final built = Casl2x.build([{name: "main.cas", text: CALLER}, {name: "lib.cas", text: LIB}]);
		Assert.same(built.labels, linked.labels);
	}

	// --- エラーの段 ---

	/** アセンブルのエラーは assemble。 **/
	function testAssembleStage() {
		Assert.same(["assemble"], stages(CaslRig.build(program(["        LAD   GR1,#84"]))));
		// GLOBAL に書いたラベルを定義していないのは、アセンブルのエラー（4 章）
		Assert.same(["assemble"], stages(CaslRig.build(program(["        GLOBAL NOWHERE", "        RET"]))));
	}

	/** 5.5 節のリンクのエラーは link。 **/
	function testLinkStage() {
		// 連係できないラベル
		Assert.same(["link"], stages(CaslRig.build(program(["        JUMP  NOWHERE"]))));
		// 最初のプログラムの実行開始番地が 0x0010 でない
		Assert.same(["link"], stages(CaslRig.build("MAIN    START\n        RET\n        END\n")));
		// 入口名の重なり
		Assert.same(["link"], stages(buildTwo(MAIN + SUB, SUB)));
		// プログラムが 1 つもない
		final none = Casl2x.build([]);
		Assert.same(["link"], stages(none));
		Assert.equals("", none.errors[0].file);
	}

	/** アセンブルのエラーがあってもリンクのエラーを足すので、1 つの結果に両方が混ざる。並びはファイル、行、列の順。 **/
	function testMixedStages() {
		final r = CaslRig.build(program(["        JUMP  NOWHERE", "        LAD   GR1,#84"]));
		Assert.equals(2, r.errors.length, messages(r));
		Assert.same(["link", "assemble"], stages(r));
	}

	/** CXO として読めないエラーは link。 **/
	function testUnreadableCxoStage() {
		final r = Casl2x.link([{name: "bad.cxo.json", text: "not json"}]);
		Assert.same(["link"], stages(r));
		Assert.equals("bad.cxo.json", r.errors[0].file);
	}

	/** `assemble` のエラーは assemble。 **/
	function testAssembleEntryStage() {
		final r = Casl2x.assemble({name: "a.cas", text: program(["        LAD   GR1,#84"])});
		Assert.same(["assemble"], stages(r));
	}
}
