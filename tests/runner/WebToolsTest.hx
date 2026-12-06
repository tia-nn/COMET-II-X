import comet2x.loader.ReadMemH.ImageFormatError;
import comet2x.web.WebTools;
import utest.Assert;
import utest.Test;

/**
	`comet2x.web.WebTools`（フロントエンド向けの API）のテスト。

	期待値の基準は docs/design/basic/simulator.md 2 章:
	- `instructionLength` は 1 か 2、不正命令なら 0。不正かどうかは第 1 ワードだけで決まる。
	- `disassemble` は `LAD GR1,#0041`、`ADDA GR1,GR2`、`LD GR1,#0060,GR2` の形。番地は `#` 付きの 16 進 4 桁、指標が 0 なら書かない。
	  段階 2 の命令は `SVC #0001`、`LDC GR1,SP`、`STC GR2,VTB`、`IRET` の形（制御レジスタは CPU 仕様 3.3 節の名前）。
	  不正命令は `DC #FFFF` のように書く。
	- `imageLineAddresses` は行ごとの番地。ワードの行以外は -1。形式の誤りは `loadImage` と同じ例外。
	命令の符号と不正命令の条件は CPU 仕様 6 章（段階 2 では `EI`、`DI`、`HLT` は不正命令）。逆アセンブルはモードを見ない。
**/
class WebToolsTest extends Test {
	// --- instructionLength ---
	function testLengthOfOneWordInstructions() {
		for (first in [
			0x0000, 0x1412, 0x2412, 0x2512, 0x2612, 0x2712, 0x3412, 0x3512, 0x3612, 0x4412, 0x4512, 0x7110, 0x8100, 0x9010, 0x9123, 0xA000
		]) {
			Assert.equals(1, WebTools.instructionLength(first), hex(first));
		}
	}

	function testLengthOfTwoWordInstructions() {
		for (first in [
			0x1012, 0x1112, 0x1212, 0x2012, 0x2112, 0x2212, 0x2312, 0x3012, 0x3112, 0x3212, 0x4012, 0x4112, 0x5012, 0x5112, 0x5212, 0x5312, 0x6102, 0x6202,
			0x6302, 0x6402, 0x6502, 0x6602, 0x7002, 0x8002, 0xF000, 0xF0F7
		]) {
			Assert.equals(2, WebTools.instructionLength(first), hex(first));
		}
	}

	/** 未定義の OP、GR の番号が 8 以上、割り当てのない制御レジスタは 0。 **/
	function testLengthOfIllegal() {
		for (first in [
			0x0100, 0x1300, 0x1500, 0x2800, 0x3300, 0x4200, 0x5400, 0x6000, 0x6700, 0x7200, 0x8200, 0x9200, 0xA400, 0xA500, 0xB000, 0xE000, 0xF100, 0xFFFF
		]) {
			Assert.equals(0, WebTools.instructionLength(first), hex(first));
		}
		// GR の番号のフィールドが 8 以上
		Assert.equals(0, WebTools.instructionLength(0x1080));
		Assert.equals(0, WebTools.instructionLength(0x1008));
		Assert.equals(0, WebTools.instructionLength(0x1489));
		Assert.equals(0, WebTools.instructionLength(0x7180));
		Assert.equals(0, WebTools.instructionLength(0x9080));
		Assert.equals(0, WebTools.instructionLength(0xF008));
		// 制御レジスタの番号が 4 以上
		Assert.equals(0, WebTools.instructionLength(0x9004));
		Assert.equals(0, WebTools.instructionLength(0x910F));
	}

	/** r のフィールドを使わない命令（分岐、`PUSH`、`CALL`、`SVC`）では r を検査しない。`IRET` はどちらも検査しない。 **/
	function testUnusedRegisterFieldIsNotChecked() {
		Assert.equals(2, WebTools.instructionLength(0xF0F0));
		Assert.equals(1, WebTools.instructionLength(0xA0FF));
		Assert.equals(1, WebTools.instructionLength(0xA1FF));
		Assert.equals(1, WebTools.instructionLength(0xA2FF));
		Assert.equals(1, WebTools.instructionLength(0xA3FF));
		Assert.equals(2, WebTools.instructionLength(0x64F0));
		Assert.equals(2, WebTools.instructionLength(0x70F0));
		Assert.equals(2, WebTools.instructionLength(0x80F0));
		Assert.equals(0, WebTools.instructionLength(0x6408));
	}

	// --- disassemble ---

	function testDisassembleExamplesFromDesign() {
		Assert.equals("LAD GR1,#0041", WebTools.disassemble(0x1210, 0x0041));
		Assert.equals("ADDA GR1,GR2", WebTools.disassemble(0x2412, 0));
		Assert.equals("LD GR1,#0060,GR2", WebTools.disassemble(0x1012, 0x0060));
		Assert.equals("DC #FFFF", WebTools.disassemble(0xFFFF, 0));
		Assert.equals("SVC #0001", WebTools.disassemble(0xF000, 0x0001));
		Assert.equals("LDC GR1,SP", WebTools.disassemble(0x9010, 0));
		Assert.equals("STC GR2,VTB", WebTools.disassemble(0x9121, 0));
		Assert.equals("IRET", WebTools.disassemble(0xA000, 0));
	}

	function testDisassembleStage2() {
		Assert.equals("LDC GR0,SP", WebTools.disassemble(0x9000, 0x1234));
		Assert.equals("LDC GR3,VTB", WebTools.disassemble(0x9031, 0));
		Assert.equals("LDC GR5,KSP", WebTools.disassemble(0x9052, 0));
		Assert.equals("LDC GR7,DSP", WebTools.disassemble(0x9073, 0));
		Assert.equals("STC GR1,SP", WebTools.disassemble(0x9110, 0));
		Assert.equals("STC GR4,KSP", WebTools.disassemble(0x9142, 0));
		Assert.equals("STC GR6,DSP", WebTools.disassemble(0x9163, 0));
		Assert.equals("SVC #FFFF,GR7", WebTools.disassemble(0xF007, 0xFFFF));
		// 使わないフィールドは文字列に出さない
		Assert.equals("SVC #0002", WebTools.disassemble(0xF050, 0x0002));
		Assert.equals("IRET", WebTools.disassemble(0xA0FF, 0x1234));
	}

	/** 段階 3 の `EI`、`DI`、`HLT`。使わないフィールドと第 2 ワードは文字列に出さない。 **/
	function testDisassembleStage3() {
		Assert.equals(1, WebTools.instructionLength(0xA100));
		Assert.equals(1, WebTools.instructionLength(0xA200));
		Assert.equals(1, WebTools.instructionLength(0xA300));
		Assert.equals("EI", WebTools.disassemble(0xA100, 0));
		Assert.equals("DI", WebTools.disassemble(0xA200, 0));
		Assert.equals("HLT", WebTools.disassemble(0xA300, 0));
		Assert.equals("EI", WebTools.disassemble(0xA1FF, 0x1234));
		Assert.equals("DI", WebTools.disassemble(0xA278, 0x1234));
		Assert.equals("HLT", WebTools.disassemble(0xA3F0, 0x1234));
	}

	function testDisassembleOneWord() {
		Assert.equals("NOP", WebTools.disassemble(0x0000, 0x1234));
		Assert.equals("LD GR0,GR7", WebTools.disassemble(0x1407, 0));
		Assert.equals("SUBA GR3,GR4", WebTools.disassemble(0x2534, 0));
		Assert.equals("ADDL GR5,GR6", WebTools.disassemble(0x2656, 0));
		Assert.equals("SUBL GR7,GR0", WebTools.disassemble(0x2770, 0));
		Assert.equals("AND GR1,GR1", WebTools.disassemble(0x3411, 0));
		Assert.equals("OR GR2,GR3", WebTools.disassemble(0x3523, 0));
		Assert.equals("XOR GR4,GR5", WebTools.disassemble(0x3645, 0));
		Assert.equals("CPA GR6,GR7", WebTools.disassemble(0x4467, 0));
		Assert.equals("CPL GR0,GR1", WebTools.disassemble(0x4501, 0));
		Assert.equals("POP GR3", WebTools.disassemble(0x7130, 0));
		Assert.equals("RET", WebTools.disassemble(0x8100, 0));
	}

	function testDisassembleTwoWord() {
		Assert.equals("ST GR2,#0100", WebTools.disassemble(0x1120, 0x0100));
		Assert.equals("ADDA GR1,#ABCD,GR7", WebTools.disassemble(0x2017, 0xABCD));
		Assert.equals("SUBA GR1,#0000", WebTools.disassemble(0x2110, 0x0000));
		Assert.equals("ADDL GR1,#FFFF", WebTools.disassemble(0x2210, 0xFFFF));
		Assert.equals("SUBL GR1,#0001", WebTools.disassemble(0x2310, 0x0001));
		Assert.equals("AND GR1,#00FF", WebTools.disassemble(0x3010, 0x00FF));
		Assert.equals("OR GR1,#0F00", WebTools.disassemble(0x3110, 0x0F00));
		Assert.equals("XOR GR1,#F0F0", WebTools.disassemble(0x3210, 0xF0F0));
		Assert.equals("CPA GR1,#0010", WebTools.disassemble(0x4010, 0x0010));
		Assert.equals("CPL GR1,#0010,GR1", WebTools.disassemble(0x4111, 0x0010));
		Assert.equals("SLA GR1,#0003", WebTools.disassemble(0x5010, 0x0003));
		Assert.equals("SRA GR1,#0010", WebTools.disassemble(0x5110, 0x0010));
		Assert.equals("SLL GR1,#0000,GR2", WebTools.disassemble(0x5212, 0x0000));
		Assert.equals("SRL GR1,#0001", WebTools.disassemble(0x5310, 0x0001));
		Assert.equals("JMI #0020", WebTools.disassemble(0x6100, 0x0020));
		Assert.equals("JNZ #0020", WebTools.disassemble(0x6200, 0x0020));
		Assert.equals("JZE #0020", WebTools.disassemble(0x6300, 0x0020));
		Assert.equals("JUMP #0020,GR3", WebTools.disassemble(0x6403, 0x0020));
		Assert.equals("JPL #0020", WebTools.disassemble(0x6500, 0x0020));
		Assert.equals("JOV #0020", WebTools.disassemble(0x6600, 0x0020));
		Assert.equals("PUSH #0005,GR1", WebTools.disassemble(0x7001, 0x0005));
		Assert.equals("CALL #1000", WebTools.disassemble(0x8000, 0x1000));
	}

	/** 使わない r のフィールドは文字列に出さない。 **/
	function testDisassembleIgnoresUnusedRegisterField() {
		Assert.equals("JUMP #0020", WebTools.disassemble(0x64F0, 0x0020));
		Assert.equals("PUSH #0000", WebTools.disassemble(0x7050, 0x0000));
		Assert.equals("CALL #0030", WebTools.disassemble(0x8070, 0x0030));
	}

	/** 不正命令は第 1 ワードだけを DC で書く。第 2 ワードは使わない。 **/
	function testDisassembleIllegal() {
		Assert.equals("DC #FFFF", WebTools.disassemble(0xFFFF, 0x1234));
		Assert.equals("DC #0100", WebTools.disassemble(0x0100, 0));
		Assert.equals("DC #1080", WebTools.disassemble(0x1080, 0x0041));
		Assert.equals("DC #1489", WebTools.disassemble(0x1489, 0));
		Assert.equals("DC #F008", WebTools.disassemble(0xF008, 0x0000));
		Assert.equals("DC #9004", WebTools.disassemble(0x9004, 0));
		Assert.equals("DC #A400", WebTools.disassemble(0xA400, 0));
	}

	/** 番地は 16 進 4 桁で、0 埋めし、大文字で書く。 **/
	function testDisassembleHexFormat() {
		Assert.equals("LAD GR0,#000A", WebTools.disassemble(0x1200, 0x000A));
		Assert.equals("LAD GR0,#BEEF", WebTools.disassemble(0x1200, 0xBEEF));
	}

	// --- imageLineAddresses ---

	function testLineAddresses() {
		final text = ["// header", "", "@0010", "1210 // LAD", "0003", "@0100", "  FFFF  ", "// end"].join("\n");
		Assert.same([-1, -1, -1, 0x0010, 0x0011, -1, 0x0100, -1], WebTools.imageLineAddresses(text));
	}

	/** 番地を指定しなければ 0 から。CRLF も同じ行として扱う。 **/
	function testLineAddressesFromZeroWithCrlf() {
		Assert.same([0, 1, -1], WebTools.imageLineAddresses("0001\r\n0002\r\n"));
	}

	/** 配列は行ごとに 1 つ。末尾の改行の後の空の行も -1 として数える。 **/
	function testLineAddressesLength() {
		Assert.same([-1], WebTools.imageLineAddresses(""));
		Assert.same([0, -1], WebTools.imageLineAddresses("0000\n"));
	}

	/** 同じ番地を 2 度書いたら、どちらの行もその番地。 **/
	function testLineAddressesRepeatedAddress() {
		Assert.same([-1, 0x0010, -1, 0x0010], WebTools.imageLineAddresses("@0010\n0001\n@0010\n0002"));
	}

	/** 形式の誤りは `loadImage` と同じく `ImageFormatError` で、誤りの行を持つ。 **/
	function testLineAddressesFormatError() {
		expectError("0000\n12345", 2);
		expectError("@EFFF\n0000\n0000", 3);
		expectError("// c\nZZZZ", 2);
	}

	// --- 道具 ---

	static function expectError(text:String, line:Int, ?pos:haxe.PosInfos) {
		try {
			WebTools.imageLineAddresses(text);
			Assert.fail("expected ImageFormatError", pos);
		} catch (e:ImageFormatError) {
			Assert.equals(line, e.line, pos);
		}
	}

	static function hex(v:Int):String {
		return StringTools.hex(v, 4);
	}
}
