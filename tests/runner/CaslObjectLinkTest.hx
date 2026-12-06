import CaslRig.program;
import casl2x.Casl2x;
import utest.Assert;
import utest.Test;

/**
	`Casl2x.link`（CXO を並べて連係する。段階 4b）と、ソースを 2 つ以上渡した `Casl2x.build` のテスト。

	期待値の基準:
	- CASL II/X 仕様 1.1 節（`START` のないファイルもオブジェクトファイルを出し、リンカがエラーにする）
	- CASL II/X 仕様 2.1 節、2.2 節（渡した順に並べる、ほかのファイルの公開名への連係）、2.3 節（複数のファイルの名前の並べ方）
	- CASL II/X 仕様 3 章（CXO の `source`、`format`、`version`、欄、番地と値の範囲）
	- docs/design/basic/casl2x.md 1 章（`link` の `name` は CXO として読めないときのエラーにだけ使う。ほかは `source`。
	  `build` の結果と `assemble` から `link` を通した結果は同じ）、4 章（プログラムが 1 つもないときは、ファイル名が空、行 0、列 0）
	- CXO の検査は形だけ（JSON、`format`、`version` が 1、欄と型、番地と値の範囲）。ユーザーと決めた
**/
class CaslObjectLinkTest extends Test {
	static final MAIN = program(["        CALL  SUB", "        RET"]);
	static final SUB = "SUB     START\n        LAD   GR1,X\n        RET\nX       DC    5\n        END\n";

	static function assemble(name:String, text:String):String {
		final r = Casl2x.assemble({name: name, text: text});
		Assert.same([], [for (e in r.errors) '${e.line}:${e.column} ${e.message}']);
		final o = r.object;
		return o != null ? o : "";
	}

	static function errorsOf(r:BuildResult):Array<String> {
		return [for (e in r.errors) '${e.file}:${e.line}:${e.column}'];
	}

	// --- build と link が同じになること ---

	/** 2 つのソースを `build` したものと、それぞれを `assemble` して `link` したものは同じ。 **/
	function testBuildEqualsAssembleLink() {
		final built = Casl2x.build([{name: "main.cas", text: MAIN}, {name: "sub.cas", text: SUB}]);
		final linked = Casl2x.link([
			{name: "main.cxo.json", text: assemble("main.cas", MAIN)},
			{name: "sub.cxo.json", text: assemble("sub.cas", SUB)}
		]);
		Assert.same([], errorsOf(built));
		Assert.same([], errorsOf(linked));
		Assert.notNull(built.image);
		Assert.equals(built.image, linked.image);
		Assert.same(built.labels, linked.labels);
		Assert.same(built.lines, linked.lines);
	}

	/** ほかのファイルの入口名に連係する。2 つ目のファイルのプログラムは 1 つ目の直後に置く。 **/
	function testCrossFileLink() {
		final r = Casl2x.build([{name: "main.cas", text: MAIN}, {name: "sub.cas", text: SUB}]);
		final image = r.image;
		Assert.notNull(image);
		if (image == null) {
			return;
		}
		// MAIN: CALL が 0x10〜0x11、RET が 0x12。SUB は 0x13 から（LAD が 0x13〜0x14、RET が 0x15、X が 0x16）
		final m = new Map<Int, Int>();
		for (w in comet2x.loader.ReadMemH.parse(image, 0x10000)) {
			m.set(w.addr, w.value);
		}
		Assert.same([0x8000, 0x0013, 0x8100, 0x1210, 0x0016, 0x8100, 0x0005], [for (a in 0x10...0x17) m.get(a)]);
	}

	/** 先頭のコメントの 1 行目に、ファイルの名前を渡した順に `, ` で区切って並べる（仕様 2.3 節）。ファイル名は CXO の `source`。 **/
	function testHeaderFileNames() {
		final built = Casl2x.build([{name: "main.cas", text: MAIN}, {name: "sub.cas", text: SUB}]);
		final linked = Casl2x.link([
			{name: "a.cxo.json", text: assemble("main.cas", MAIN)},
			{name: "b.cxo.json", text: assemble("sub.cas", SUB)}
		]);
		for (r in [built, linked]) {
			final image = r.image;
			Assert.notNull(image);
			if (image != null) {
				Assert.equals("// CASL II/X: main.cas, sub.cas", image.split("\n")[0]);
				Assert.isTrue(image.indexOf("// ---- SUB（sub.cas:1）----") >= 0, image);
			}
		}
	}

	/** リンクのエラーのファイル名は、CXO のファイルの名前ではなく、その中の `source`。 **/
	function testLinkErrorUsesSource() {
		final r = Casl2x.link([{name: "main.cxo.json", text: assemble("main.cas", MAIN)}]);
		Assert.same(["main.cas:3:15"], errorsOf(r));
		Assert.isNull(r.image);
		Assert.same([], r.labels);
		Assert.same([], r.lines);
	}

	// --- プログラムが 1 つもない ---

	/** `START` のないファイルも、アセンブラは CXO を出す（仕様 1.1 節）。 **/
	function testAssembleFileWithoutStart() {
		for (text in ["", "; 注釈だけ\n", "\n\n"]) {
			final o = assemble("empty.cas", text);
			final cxo:Any = haxe.Json.parse(o);
			Assert.same([], Reflect.field(cxo, "programs"));
			Assert.equals("empty.cas", Reflect.field(cxo, "source"));
		}
	}

	/** プログラムが 1 つもなければ、リンクのエラー（ファイル名は空、行 0、列 0）。 **/
	function testNoProgram() {
		Assert.same([":0:0"], errorsOf(Casl2x.link([])));
		Assert.same([":0:0"], errorsOf(Casl2x.link([{name: "e.cxo.json", text: assemble("empty.cas", "")}])));
		Assert.same([":0:0"], errorsOf(Casl2x.build([{name: "empty.cas", text: "; 注釈だけ\n"}])));
		Assert.same([":0:0"], errorsOf(Casl2x.build([{name: "a.cas", text: ""}, {name: "b.cas", text: ""}])));
	}

	/** `START` のないファイルがあっても、ほかのファイルのプログラムをリンクできる。 **/
	function testEmptyFileAmongOthers() {
		final r = Casl2x.build([
			{name: "empty.cas", text: ""},
			{name: "main.cas", text: program(["        RET"])}
		]);
		Assert.same([], errorsOf(r));
		Assert.notNull(r.image);
	}

	// --- CXO の形の検査 ---

	/** CXO として読めなければ、エラーの `file` は CXO のファイルの名前、行 0、列 0。イメージは作らない。 **/
	function testUnreadable() {
		final good = assemble("main.cas", program(["        RET"]));
		final cases = [
			"not json",
			"[]",
			StringTools.replace(good, '"format": "cxo"', '"format": "cxf"'),
			StringTools.replace(good, '"version": 1', '"version": 2'),
			StringTools.replace(good, '"source": "main.cas",', ""),
			StringTools.replace(good, '"entry": 16', '"entry": "16"'),
			StringTools.replace(good, '"value": 33024', '"value": 65536'),
			StringTools.replace(good, '"value": 33024', '"value": -1'),
			StringTools.replace(good, '"value": 33024', '"value": 1.5'),
			StringTools.replace(good, '"kind": "instruction"', '"kind": "foo"'),
		];
		for (text in cases) {
			Assert.notEquals(good, text == "not json" || text == "[]" ? "" : text, "the case did not change the CXO");
			final r = Casl2x.link([{name: "bad.cxo.json", text: text}]);
			Assert.same(["bad.cxo.json:0:0"], errorsOf(r), text);
			Assert.isNull(r.image);
			Assert.same([], r.labels);
			Assert.same([], r.lines);
		}
	}

	/**
		ラベルと `DS 0` は相対番地 65536 を指してよい（CASL II/X 仕様 1.5 節、3.2 節）。アセンブラは CXO を出し、リンカは読める。
		装置の領域にかかるので、リンクのエラー（`START` の行）になる。
	**/
	function testPosition65536() {
		final text = "MAIN    START\n        DS    65536\nX       DS    0\n        END\n";
		final o = assemble("big.cas", text);
		final r = Casl2x.link([{name: "big.cxo.json", text: o}]);
		Assert.isTrue(r.errors.length > 0);
		for (e in r.errors) {
			Assert.equals("big.cas", e.file, e.message);
		}
		Assert.contains("big.cas:1:0", errorsOf(r));
	}

	/** 読めない CXO が 1 つあれば、ほかの CXO が正しくても連係しない。読めないものはすべて報告し、渡した順に並べる。 **/
	function testUnreadableAmongOthers() {
		final good = assemble("main.cas", program(["        RET"]));
		final r = Casl2x.link([
			{name: "x.cxo.json", text: "{"},
			{name: "main.cxo.json", text: good},
			{name: "y.cxo.json", text: "{}"}
		]);
		Assert.same(["x.cxo.json:0:0", "y.cxo.json:0:0"], errorsOf(r));
		Assert.isNull(r.image);
	}
}
