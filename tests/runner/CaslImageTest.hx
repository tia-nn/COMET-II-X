import casl2x.Casl2x;
import utest.Assert;
import utest.Test;

/**
	イメージの出力、ラベルの表、行の表のテスト。

	期待値の基準:
	- CASL II/X 仕様 2.3 節（コメントを付けるワード、元の行の整え方、マクロ、リテラル、`START`・`DS`・`ORG` の行、先頭の表、区切りの行、`@番地`）
	- docs/design/detail/casl2x.md 2.4 節（同じ番地では 1 行のコメントを先に、ワードは 16 進数の大文字 4 桁、行の区切りは `\n`、
	  ファイルの終わりにも `\n`、先頭の表の欄の幅）、4.2 節（ラベルの表）、4.3 節（行の表）
**/
class CaslImageTest extends Test {
	static final SOURCE = [
		"MAIN    START", // 1
		"        ORG   16", // 2
		"BEGIN\tLAD   GR1,BUF", // 3（タブは間隔 1 つになる）
		"        LD    GR2,=#0001", // 4
		"SAVE    RPUSH", // 5
		"\tRET", // 6
		"BUF     DS    2", // 7
		"DATA    DC    'AB',5   ", // 8（行末の空白は落とす）
		"        DC    3", // 9（ラベルがないので、コメントを付けない）
		"        END", // 10
		"SUB     START", // 11
		"        RET", // 12
		"        END" // 13
	]
		.join("\n") + "\n";

	function testImage() {
		final expected = [
			"// CASL II/X: test.cas",
			"//",
			"// プログラム  先頭  大きさ  実行開始",
			"// MAIN        0000  002A    0010",
			"// SUB         002A  0001    002A",
			"",
			"// ---- MAIN（test.cas:1）----",
			"@0000",
			"// 0000: MAIN    START",
			"// 0010:         ORG   16",
			"@0010",
			"1210 // 0010: BEGIN LAD   GR1,BUF",
			"0023",
			"1020 // 0012:         LD    GR2,=#0001",
			"0029",
			"// SAVE    RPUSH",
			"7001 // 0014: PUSH 0,GR1 (RPUSH)",
			"0000",
			"7002 // 0016: PUSH 0,GR2 (RPUSH)",
			"0000",
			"7003 // 0018: PUSH 0,GR3 (RPUSH)",
			"0000",
			"7004 // 001A: PUSH 0,GR4 (RPUSH)",
			"0000",
			"7005 // 001C: PUSH 0,GR5 (RPUSH)",
			"0000",
			"7006 // 001E: PUSH 0,GR6 (RPUSH)",
			"0000",
			"7007 // 0020: PUSH 0,GR7 (RPUSH)",
			"0000",
			"8100 // 0022:  RET",
			"// 0023: BUF     DS    2",
			"@0025",
			"0041 // 0025: DATA    DC    'AB',5",
			"0042",
			"0005",
			"0003",
			"0001 // 0029: =#0001",
			"",
			"// ---- SUB（test.cas:11）----",
			"@002A",
			"// 002A: SUB     START",
			"8100 // 002A:         RET"
		].join("\n") + "\n";
		final r = CaslRig.build(SOURCE);
		Assert.same([], CaslRig.positions(r), CaslRig.messages(r));
		assertLines(expected, r.image);
	}

	/** `ORG` で番地を戻したときも、ワードは番地の順に並べ、続かない番地の前にだけ `@番地` を書く。 **/
	function testOrgOrder() {
		final source = [
			"MAIN    START",
			"        ORG   16",
			"        JUMP  L",
			"        ORG   32",
			"L       RET",
			"        ORG   18",
			"        NOP",
			"        END"
		].join("\n") + "\n";
		final expected = [
			"// CASL II/X: test.cas",
			"//",
			"// プログラム  先頭  大きさ  実行開始",
			"// MAIN        0000  0021    0010",
			"",
			"// ---- MAIN（test.cas:1）----",
			"@0000",
			"// 0000: MAIN    START",
			"// 0010:         ORG   16",
			"@0010",
			"6400 // 0010:         JUMP  L",
			"0020",
			"// 0012:         ORG   18",
			"0000 // 0012:         NOP",
			"// 0020:         ORG   32",
			"@0020",
			"8100 // 0020: L       RET"
		].join("\n") + "\n";
		assertLines(expected, CaslRig.build(source).image);
	}

	/** リテラルのコメントは、ソースに書いたとおり（文字定数も）。各リテラルの最初のワードにだけ付ける。 **/
	function testLiteralComments() {
		final source = CaslRig.program(["        LD    GR1,='A''B'", "        LD    GR2,=-1"]);
		final image = CaslRig.build(source).image;
		Assert.notNull(image);
		final lines = image != null ? image.split("\n") : [];
		final i = lines.indexOf("0041 // 0014: ='A''B'");
		Assert.isTrue(i >= 0, image);
		Assert.same(["0027", "0042", "FFFF // 0017: =-1"], lines.slice(i + 1, i + 4));
	}

	/** 全ラベルとその番地。入口名は実行開始番地。違うプログラムの同じ名前も別に入れる（docs/design/basic/casl2x.md 2 章）。 **/
	function testLabels() {
		final r = CaslRig.build(SOURCE);
		final actual = [for (l in r.labels) '${hex(l.address)} ${l.program}.${l.name}'];
		// 番地の順。同じ番地の並びは決めていないので、比べる前に名前で並べる
		final sorted = actual.copy();
		sorted.sort((a, b) -> a < b ? -1 : a > b ? 1 : 0);
		Assert.same([
			"0010 MAIN.BEGIN",
			"0010 MAIN.MAIN",
			"0014 MAIN.SAVE",
			"0023 MAIN.BUF",
			"0025 MAIN.DATA",
			"002A SUB.SUB"
		], sorted);
		Assert.same([for (l in r.labels) l.address], [for (s in sorted) Std.parseInt("0x" + s.substr(0, 4))]);
	}

	/** ラベルを定義したファイルと行。入口名は `START` の行（docs/design/basic/casl2x.md 2 章）。 **/
	function testLabelLines() {
		final r = CaslRig.build(SOURCE);
		final actual = [for (l in r.labels) '${l.program}.${l.name} ${l.file}:${l.line}'];
		actual.sort((a, b) -> a < b ? -1 : a > b ? 1 : 0);
		Assert.same([
			"MAIN.BEGIN test.cas:3",
			"MAIN.BUF test.cas:7",
			"MAIN.DATA test.cas:8",
			"MAIN.MAIN test.cas:1",
			"MAIN.SAVE test.cas:5",
			"SUB.SUB test.cas:11"
		], actual);
	}

	/** 命令の第 1 ワードと、`DC` の各定数の最初のワード。マクロは元の行。リテラルは入れない（docs/design/basic/casl2x.md 3 章）。 **/
	function testLines() {
		final r = CaslRig.build(SOURCE);
		final actual = [for (l in r.lines) '${hex(l.address)} ${l.file}:${l.line}'];
		Assert.same([
			"0010 test.cas:3",
			"0012 test.cas:4",
			"0014 test.cas:5",
			"0016 test.cas:5",
			"0018 test.cas:5",
			"001A test.cas:5",
			"001C test.cas:5",
			"001E test.cas:5",
			"0020 test.cas:5",
			"0022 test.cas:6",
			"0025 test.cas:8",
			"0027 test.cas:8",
			"0028 test.cas:9",
			"002A test.cas:12"
		], actual);
	}

	/** できたイメージは、シミュレータに読み込める。 **/
	function testLoadable() {
		final image = CaslRig.build(SOURCE).image;
		Assert.notNull(image);
		if (image != null) {
			new comet2x.Machine().loadImage(image);
			Assert.pass();
		}
	}

	/** ファイルの名前は、先頭のコメントと区切りの行に出る。 **/
	function testFileName() {
		final image = Casl2x.build([{name: "kernel/main.cas", text: CaslRig.program(["        RET"])}]).image;
		Assert.notNull(image);
		final lines = image != null ? image.split("\n") : [];
		Assert.equals("// CASL II/X: kernel/main.cas", lines[0]);
		Assert.isTrue(lines.contains("// ---- MAIN（kernel/main.cas:1）----"));
	}

	/** 行ごとに比べる（食い違った行が分かるように）。 **/
	static function assertLines(expected:String, actual:Null<String>, ?pos:haxe.PosInfos) {
		Assert.notNull(actual, pos);
		if (actual == null) {
			return;
		}
		final e = expected.split("\n");
		final a = actual.split("\n");
		for (i in 0...Std.int(Math.max(e.length, a.length))) {
			if (e[i] != a[i]) {
				Assert.fail('line ${i + 1}: expected "${e[i]}", got "${a[i]}"', pos);
				return;
			}
		}
		Assert.pass(pos);
	}

	static function hex(v:Int):String {
		return StringTools.hex(v, 4);
	}
}
