import casl2x.Casl2x;
import comet2x.loader.ReadMemH;
import utest.Assert;

/**
	casl2x のテストで使う道具。`Casl2x.build`（docs/design/basic/casl2x.md 1 章）だけを通して確かめる。

	- エラーは文面を見ず、行と列（`行:列`）で確かめる（docs/design/basic/casl2x.md 4 章）。
	- ワードは、イメージを `ReadMemH` で読み戻して番地ごとに見る。
**/
class CaslRig {
	public static inline final FILE = "test.cas";

	/** 最初のプログラムの実行開始番地を 0x0010 にするための前置き（`START` の次が `ORG 16`。CASL II/X 仕様 1.8 節）。 **/
	public static function program(body:Array<String>):String {
		return ["MAIN    START", "        ORG   16"].concat(body).concat(["        END"]).join("\n") + "\n";
	}

	public static function build(text:String):BuildResult {
		return Casl2x.build([{name: FILE, text: text}]);
	}

	/** エラーがないことを確かめ、番地 → 値を返す。 **/
	public static function words(text:String, ?pos:haxe.PosInfos):Map<Int, Int> {
		final r = build(text);
		Assert.same([], positions(r), "unexpected errors: " + messages(r), pos);
		final result = new Map<Int, Int>();
		final image = r.image;
		Assert.notNull(image, pos);
		if (image == null) {
			return result;
		}
		for (w in ReadMemH.parse(image, 0x10000)) {
			result.set(w.addr, w.value);
		}
		return result;
	}

	/** 番地 `from` から並ぶワードを確かめる。 **/
	public static function assertWords(text:String, from:Int, expected:Array<Int>, ?pos:haxe.PosInfos):Void {
		final m = words(text, pos);
		final actual = [for (i in 0...expected.length) m.exists(from + i) ? m.get(from + i) : -1];
		Assert.same(expected.map(hex), actual.map(hex), pos);
	}

	/** エラーの位置（`行:列`）の並びを確かめる。イメージは null。 **/
	public static function assertErrors(text:String, expected:Array<String>, ?pos:haxe.PosInfos):Void {
		final r = build(text);
		Assert.same(expected, positions(r), messages(r), pos);
		Assert.isNull(r.image, pos);
		Assert.same([], r.labels, pos);
		Assert.same([], r.lines, pos);
	}

	/** エラーの行の並びだけを確かめる（列を仕様で決めていないもの）。イメージは null。 **/
	public static function assertErrorLines(text:String, expected:Array<Int>, ?pos:haxe.PosInfos):Void {
		final r = build(text);
		Assert.same(expected, [for (e in r.errors) e.line], messages(r), pos);
		Assert.isNull(r.image, pos);
	}

	/** ラベルの表で、そのラベルの番地。なければ -1。 **/
	public static function labelAddress(text:String, program:String, name:String, ?pos:haxe.PosInfos):Int {
		final r = build(text);
		Assert.same([], positions(r), messages(r), pos);
		for (l in r.labels) {
			if (l.program == program && l.name == name) {
				return l.address;
			}
		}
		return -1;
	}

	/** エラーが 1 つ以上あり、イメージが null であることだけを確かめる（列を決めにくいもの）。 **/
	public static function assertFails(text:String, ?pos:haxe.PosInfos):Void {
		final r = build(text);
		Assert.isTrue(r.errors.length > 0, "expected errors", pos);
		Assert.isNull(r.image, pos);
	}

	public static function positions(r:BuildResult):Array<String> {
		return [for (e in r.errors) '${e.line}:${e.column}'];
	}

	public static function messages(r:BuildResult):String {
		return [for (e in r.errors) '${e.file}:${e.line}:${e.column} ${e.message}'].join(" / ");
	}

	public static function hex(v:Int):String {
		return v < 0 ? "none" : StringTools.hex(v, 4);
	}
}
