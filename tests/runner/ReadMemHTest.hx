import comet2x.loader.ReadMemH;
import haxe.PosInfos;
import utest.Assert;
import utest.Test;

/** `ImageWord` から番地と値だけを取り出したもの。 **/
private typedef AddrValue = {addr:Int, value:Int};

/**
	`comet2x.loader.ReadMemH`（イメージの解析）のテスト。

	期待値の基準は CPU 仕様 5.7 節のイメージの形式:
	1 行に 1 ワードを 16 進数 4 桁で書く。`@hhhh` の行で次のワードの番地を指定する。`//` から行末まではコメント。
	それに外れるもの（桁数の違い、16 進数でない文字、1 行に 2 ワード）は形式の誤り。
**/
class ReadMemHTest extends Test {
	static inline final SIZE = 0xF000;

	function testEmptyText() {
		Assert.same([], parse(""));
		Assert.same([], parse("\n\n  \n"));
		Assert.same([], parse("// only comments\n// here"));
	}

	/** 番地を指定しなければ 0 から並ぶ。 **/
	function testWordsStartAtZero() {
		Assert.same([w(0x0000, 0x1234), w(0x0001, 0xABCD), w(0x0002, 0x0000)], parse("1234\nABCD\n0000"));
	}

	/** `@hhhh` の後は、その番地から 1 つずつ進む。何度でも指定できる。 **/
	function testAddressDirective() {
		final text = "@0010\n1210\n0003\n@0100\nFFFF\n@0005\n0001";
		Assert.same([w(0x0010, 0x1210), w(0x0011, 0x0003), w(0x0100, 0xFFFF), w(0x0005, 0x0001)], parse(text));
	}

	function testLowercaseHex() {
		Assert.same([w(0x00AB, 0xBEEF)], parse("@00ab\nbeef"));
		Assert.same([w(0x0000, 0xABCD)], parse("aBcD"));
	}

	/** コメント、空の行、前後の空白、CRLF は無視する。 **/
	function testCommentsAndWhitespace() {
		final text = [
			"// header",
			"",
			"@0010   // start",
			"  1210 // LAD GR1,3",
			"\t0003\t",
			"0004//no space",
			"// @0200 is in a comment",
			"0005\r",
			"   ",
		].join("\n");
		Assert.same([w(0x0010, 0x1210), w(0x0011, 0x0003), w(0x0012, 0x0004), w(0x0013, 0x0005)], parse(text));
		Assert.same([w(0x0000, 0x0001), w(0x0001, 0x0002)], parse("0001\r\n0002\r\n"));
	}

	/** 同じ番地に 2 度書いたら、後のワードが残るよう、書かれた順に返す。 **/
	function testKeepsOrderWhenAddressesRepeat() {
		Assert.same([w(0x0010, 0x0001), w(0x0010, 0x0002)], parse("@0010\n0001\n@0010\n0002"));
	}

	/** 上限の直前の番地までは書ける。番地の指定だけなら、上限以上でもよい。 **/
	function testUpToSize() {
		Assert.same([w(0xEFFF, 0x1234)], parse("@EFFF\n1234"));
		Assert.same([], parse("@F000"));
		Assert.same([], parse("@FFFF"));
	}

	/** 各ワードは、書かれた行の番号（1 から。コメントや空の行、`@` の行も数える）を持つ。 **/
	function testWordLineNumbers() {
		final text = "// header\n\n@0010\n1210 // c\n0003\r\n@0005\n\n0001";
		final lines = [for (iw in ReadMemH.parse(text, SIZE)) iw.line];
		Assert.same([4, 5, 8], lines);
	}

	// --- 形式の誤り ---

	function testWrongDigitCountIsError() {
		for (text in ["123", "12345", "1", "@123\n0000", "@12345\n0000", "@\n0000"]) {
			expectError(text, 1);
		}
	}

	function testNonHexIsError() {
		for (text in ["12G4", "0x12", "+123", "-123", "12.4", "@00G0\n0000", "@ 0010\n0000", "#123"]) {
			expectError(text, 1);
		}
	}

	/** 1 行に 1 ワード。空白で区切って並べるのも誤り。 **/
	function testTwoWordsOnOneLineIsError() {
		expectError("1234 5678", 1);
		expectError("@0010 1234", 1);
		expectError("12_34", 1);
	}

	/** 上限以上の番地にワードを書くのは誤り。上限の直前から書き続けて越えた場合も同じ。 **/
	function testWordOutsideMemoryIsError() {
		expectError("@F000\n0000", 2);
		expectError("@FF01\n0001", 2);
		expectError("@EFFE\n0001\n0002\n0003", 4);
	}

	/** 誤りの行番号は 1 から数え、コメントや空の行も数える。 **/
	function testErrorReportsLineNumber() {
		expectError("// comment\n\n1234\n12345", 4);
		expectError("0000\r\n0000\r\nZZZZ\r\n", 3);
	}

	// --- 道具 ---

	/** 番地と値だけを比べる。行番号は `testWordLineNumbers` で見る。 **/
	static function parse(text:String):Array<AddrValue> {
		return [for (iw in ReadMemH.parse(text, SIZE)) {addr: iw.addr, value: iw.value}];
	}

	static function w(addr:Int, value:Int):AddrValue {
		return {addr: addr, value: value};
	}

	static function expectError(text:String, line:Int, ?pos:PosInfos) {
		final label = StringTools.replace(text, "\n", "\\n");
		try {
			final words = parse(text);
			Assert.fail('$label: expected ImageFormatError, got $words', pos);
		} catch (e:ImageFormatError) {
			Assert.equals(line, e.line, '$label: line', pos);
		}
	}
}
