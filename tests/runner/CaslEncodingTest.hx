import CaslRig.assertErrors;
import CaslRig.program;
import comet2x.web.WebTools;
import utest.Assert;
import utest.Test;

/** テストの側で書き起こした命令 1 つ。 **/
private typedef Op = {
	final mnemonic:String;

	/** `rAdrX`、`r1r2`、`adrX`、`r`、`rCr`、`none` **/
	final form:String;

	final opcode:Int;
}

/** オペランドの書き方と、期待するワード。 **/
private typedef Case = {
	final operands:String;
	final words:Array<Int>;
}

/**
	命令のエンコードと、シミュレータの `Decoder` との突き合わせ（docs/design/casl2x.md 5.3 節）。

	命令の表は、アセンブラの表を読まず、ここで書き起こす。基準:
	- 全体の仕様 2.4 節 参考 1（IPA の命令の OP と構成。第 1 ワードは OP、r/r1、x/r2 の順に 8、4、4 ビット）
	- CPU 仕様 6.1 節（追加命令の OP とフィールド）、3.3 節（制御レジスタの番号）、6.2 節（使わないフィールドは 0）
	- docs/design/casl2x.md 3.2 節（形）、3.3 節（第 2 オペランドが GR の名前なら `r1,r2`）、3.4 節（形のエラーの列）

	アセンブルしたワードを、期待した値と比べ、さらに `WebTools`（`Decoder` を使う）で長さと逆アセンブルの文字列に戻して比べる。
	段階 2 の `Decoder` は `EI`、`DI`、`HLT` を不正命令にする（CPU 仕様 6.2 節）ので、その 3 つはワードだけを比べる。
**/
class CaslEncodingTest extends Test {
	static final OPS:Array<Op> = [
		{mnemonic: "NOP", form: "none", opcode: 0x00},
		{mnemonic: "LD", form: "rAdrX", opcode: 0x10},
		{mnemonic: "ST", form: "rAdrX", opcode: 0x11},
		{mnemonic: "LAD", form: "rAdrX", opcode: 0x12},
		{mnemonic: "LD", form: "r1r2", opcode: 0x14},
		{mnemonic: "ADDA", form: "rAdrX", opcode: 0x20},
		{mnemonic: "SUBA", form: "rAdrX", opcode: 0x21},
		{mnemonic: "ADDL", form: "rAdrX", opcode: 0x22},
		{mnemonic: "SUBL", form: "rAdrX", opcode: 0x23},
		{mnemonic: "ADDA", form: "r1r2", opcode: 0x24},
		{mnemonic: "SUBA", form: "r1r2", opcode: 0x25},
		{mnemonic: "ADDL", form: "r1r2", opcode: 0x26},
		{mnemonic: "SUBL", form: "r1r2", opcode: 0x27},
		{mnemonic: "AND", form: "rAdrX", opcode: 0x30},
		{mnemonic: "OR", form: "rAdrX", opcode: 0x31},
		{mnemonic: "XOR", form: "rAdrX", opcode: 0x32},
		{mnemonic: "AND", form: "r1r2", opcode: 0x34},
		{mnemonic: "OR", form: "r1r2", opcode: 0x35},
		{mnemonic: "XOR", form: "r1r2", opcode: 0x36},
		{mnemonic: "CPA", form: "rAdrX", opcode: 0x40},
		{mnemonic: "CPL", form: "rAdrX", opcode: 0x41},
		{mnemonic: "CPA", form: "r1r2", opcode: 0x44},
		{mnemonic: "CPL", form: "r1r2", opcode: 0x45},
		{mnemonic: "SLA", form: "rAdrX", opcode: 0x50},
		{mnemonic: "SRA", form: "rAdrX", opcode: 0x51},
		{mnemonic: "SLL", form: "rAdrX", opcode: 0x52},
		{mnemonic: "SRL", form: "rAdrX", opcode: 0x53},
		{mnemonic: "JMI", form: "adrX", opcode: 0x61},
		{mnemonic: "JNZ", form: "adrX", opcode: 0x62},
		{mnemonic: "JZE", form: "adrX", opcode: 0x63},
		{mnemonic: "JUMP", form: "adrX", opcode: 0x64},
		{mnemonic: "JPL", form: "adrX", opcode: 0x65},
		{mnemonic: "JOV", form: "adrX", opcode: 0x66},
		{mnemonic: "PUSH", form: "adrX", opcode: 0x70},
		{mnemonic: "POP", form: "r", opcode: 0x71},
		{mnemonic: "CALL", form: "adrX", opcode: 0x80},
		{mnemonic: "RET", form: "none", opcode: 0x81},
		{mnemonic: "LDC", form: "rCr", opcode: 0x90},
		{mnemonic: "STC", form: "rCr", opcode: 0x91},
		{mnemonic: "IRET", form: "none", opcode: 0xA0},
		{mnemonic: "EI", form: "none", opcode: 0xA1},
		{mnemonic: "DI", form: "none", opcode: 0xA2},
		{mnemonic: "HLT", form: "none", opcode: 0xA3},
		{mnemonic: "SVC", form: "adrX", opcode: 0xF0},
	];

	/** 段階 2 の `Decoder` が不正命令にするもの。 **/
	static final UNDECODED = ["EI", "DI", "HLT"];

	/** 制御レジスタの名前と番号（CPU 仕様 3.3 節）。 **/
	static final CONTROL_REGISTERS = [
		{name: "SP", number: 0},
		{name: "VTB", number: 1},
		{name: "KSP", number: 2},
		{name: "DSP", number: 3}
	];

	/** 全命令、全形を、オペランドを書き分けてアセンブルする。 **/
	function testAllInstructions() {
		for (op in OPS) {
			for (c in cases(op)) {
				check(op, c.operands, c.words);
			}
		}
	}

	/** `r` と `x` に、GR の全番号を書ける（`x` は GR1〜GR7）。 **/
	function testAllRegisters() {
		for (r in 0...8) {
			for (x in 1...8) {
				check(OPS[1], 'GR$r,#0001,GR$x', [0x1000 | (r << 4) | x, 0x0001]);
				check(OPS[4], 'GR$r,GR$x', [0x1400 | (r << 4) | x]);
			}
			check(OPS[4], 'GR$r,GR0', [0x1400 | (r << 4)]);
		}
	}

	/** `x` に GR0 は書けない。 **/
	function testIndexGr0() {
		assertErrors(program(["        LD    GR1,#0001,GR0"]), ["3:25"]);
		assertErrors(program(["        JUMP  #0001,GR0"]), ["3:21"]);
	}

	/** 形のエラーの列: 最初に合わなかったオペランドの先頭。足りなければ命令コードの先頭（docs/design/casl2x.md 3.4 節）。 **/
	function testFormErrors() {
		assertErrors(program(["        LD    GR1"]), ["3:9"]); // 形が決まらない
		assertErrors(program(["        LD"]), ["3:9"]);
		assertErrors(program(["        LD    GR1,GR2,GR3"]), ["3:23"]);
		assertErrors(program(["        LD    #0001,GR2"]), ["3:15"]);
		assertErrors(program(["        ST    GR1,GR2"]), ["3:19"]);
		assertErrors(program(["        ST    GR1"]), ["3:9"]);
		assertErrors(program(["        ST    GR1,#0001,GR2,GR3"]), ["3:29"]);
		assertErrors(program(["        LAD   GR1,'A'"]), ["3:19"]);
		assertErrors(program(["        JUMP  GR1"]), ["3:15"]);
		assertErrors(program(["        JUMP"]), ["3:9"]);
		assertErrors(program(["        JUMP  #0001,#0002"]), ["3:21"]);
		assertErrors(program(["        POP"]), ["3:9"]);
		assertErrors(program(["        POP   #0001"]), ["3:15"]);
		assertErrors(program(["        POP   GR1,GR2"]), ["3:19"]);
		assertErrors(program(["        NOP   GR1"]), ["3:15"]);
		assertErrors(program(["        SVC   GR1"]), ["3:15"]);
	}

	/** `adr` に書けるのは、10 進定数、16 進定数、ラベル、リテラル（全体の仕様 2.2.5 節）。10 進定数は下位 16 ビット。 **/
	function testAdrKinds() {
		check(OPS[2], "GR1,65535", [0x1110, 0xFFFF], "ST GR1,#FFFF");
		check(OPS[2], "GR1,-2", [0x1110, 0xFFFE], "ST GR1,#FFFE");
		check(OPS[2], "GR1,65537", [0x1110, 0x0001], "ST GR1,#0001");
	}

	function cases(op:Op):Array<Case> {
		final base = op.opcode << 8;
		return switch (op.form) {
			case "rAdrX": [
					{operands: "GR3,#1234,GR5", words: [base | 0x35, 0x1234]},
					{operands: "GR7,#FFFF", words: [base | 0x70, 0xFFFF]},
					{operands: "GR0,#0000,GR1", words: [base | 0x01, 0x0000]}
				];
			case "r1r2": [
					{operands: "GR6,GR2", words: [base | 0x62]},
					{operands: "GR0,GR7", words: [base | 0x07]}
				];
			case "adrX": [
					{operands: "#1234,GR5", words: [base | 0x05, 0x1234]},
					{operands: "#ABCD", words: [base, 0xABCD]}
				];
			case "r": [{operands: "GR4", words: [base | 0x40]}, {operands: "GR0", words: [base]}];
			case "rCr": CONTROL_REGISTERS.map(cr -> ({operands: 'GR4,${cr.name}', words: [base | 0x40 | cr.number]} : Case));
			case _: [{operands: "", words: [base]}];
		}
	}

	/**
		アセンブルしたワードを比べ、`Decoder` で長さと文字列に戻して比べる。
		@param text 逆アセンブルの文字列。省けばソースと同じ
	**/
	function check(op:Op, operands:String, expected:Array<Int>, ?text:String, ?pos:haxe.PosInfos) {
		final source = operands == "" ? op.mnemonic : '${op.mnemonic} $operands';
		final words = CaslRig.words(program(['        $source']), pos);
		final actual = [for (i in 0...expected.length) words.exists(0x10 + i) ? words.get(0x10 + i) : -1];
		Assert.same(expected.map(CaslRig.hex), actual.map(CaslRig.hex), source, pos);
		Assert.isFalse(words.exists(0x10 + expected.length), '$source: too many words', pos);
		if (UNDECODED.contains(op.mnemonic)) {
			return;
		}
		final second = expected.length > 1 ? expected[1] : 0;
		Assert.equals(expected.length, WebTools.instructionLength(expected[0]), source, pos);
		Assert.equals(text != null ? text : source, WebTools.disassemble(actual[0], second), pos);
	}
}
