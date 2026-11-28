import comet2x.core.Decoder;
import comet2x.core.Instruction;
import comet2x.utils.Word;
import haxe.PosInfos;
import utest.Assert;
import utest.Test;

/** 命令の形。どのフィールドを使うかで分ける（全体の仕様 2.4 節の参考 1 の命令表）。 **/
private enum Form {
	/** 1 ワード長。r1 と r2 を使う。 **/
	R1R2(make:(r1:Int, r2:Int) -> Instruction);

	/** 2 ワード長。r と x を使う。 **/
	RAdrX(make:(r:Int, ea:Ea) -> Instruction);

	/** 2 ワード長。x だけを使う（r は使わない）。 **/
	AdrX(make:(ea:Ea) -> Instruction);

	/** 1 ワード長。r だけを使う（x は使わない）。 **/
	ROnly(make:(r:Int) -> Instruction);

	/** 1 ワード長。r も x も使わない。 **/
	NoOperand(inst:Instruction);
}

/**
	`comet2x.core.Decoder` のテスト。

	期待値の基準:
	- OP と命令、ワード長、フィールドの割り当て: 全体の仕様 2.4 節の参考 1 の命令表（第 1 ワードは OP、r/r1、x/r2 の順。第 2 ワードは adr）。
	- 不正命令: CPU 仕様 6.2 節。OP が定義されていない、または使う GR のフィールドの bit3 が 1 なら不正命令。
	  使わないフィールドは検査せず、無視する。x の 0 は「指標なし」で、不正ではない。
	- 不正かどうかは第 1 ワードだけで決まる（第 2 ワードの adr はどんな値でもよい）ので、
	  不正な命令は第 2 ワードを待たずに `Illegal` になること。
	- 段階 2 の追加命令の OP（CPU 仕様 6.1 節の仮置き: 90、91、A0〜A3）は、段階 1 での扱いを決めていないので検査しない。
	- `SVC`（F0）は、段階 1 ではフィールドの値によらず不正命令（CPU 仕様 6.2 節の「段階 1 だけ」の項）。
	  段階 2 で `SVC` としてデコードするようになったら、TABLE に `{op: 0xF0, form: AdrX(ea -> Svc(ea))}` を戻し、
	  `testSvcIsIllegalInStage1` を消す。
**/
class DecoderTest extends Test {
	/** IPA 仕様の命令表。期待値はここから作る。 **/
	static final TABLE:Array<{op:Int, form:Form}> = [
		{op: 0x00, form: NoOperand(Nop)},
		// ロード、ストア
		{op: 0x10, form: RAdrX((r, ea) -> Ld(r, Mem(ea)))},
		{op: 0x11, form: RAdrX((r, ea) -> St(r, ea))},
		{op: 0x12, form: RAdrX((r, ea) -> Lad(r, ea))},
		{op: 0x14, form: R1R2((r1, r2) -> Ld(r1, Reg(r2)))},
		// 算術、論理演算
		{op: 0x20, form: RAdrX((r, ea) -> Alu(Adda, r, Mem(ea)))},
		{op: 0x21, form: RAdrX((r, ea) -> Alu(Suba, r, Mem(ea)))},
		{op: 0x22, form: RAdrX((r, ea) -> Alu(Addl, r, Mem(ea)))},
		{op: 0x23, form: RAdrX((r, ea) -> Alu(Subl, r, Mem(ea)))},
		{op: 0x24, form: R1R2((r1, r2) -> Alu(Adda, r1, Reg(r2)))},
		{op: 0x25, form: R1R2((r1, r2) -> Alu(Suba, r1, Reg(r2)))},
		{op: 0x26, form: R1R2((r1, r2) -> Alu(Addl, r1, Reg(r2)))},
		{op: 0x27, form: R1R2((r1, r2) -> Alu(Subl, r1, Reg(r2)))},
		{op: 0x30, form: RAdrX((r, ea) -> Alu(And, r, Mem(ea)))},
		{op: 0x31, form: RAdrX((r, ea) -> Alu(Or, r, Mem(ea)))},
		{op: 0x32, form: RAdrX((r, ea) -> Alu(Xor, r, Mem(ea)))},
		{op: 0x34, form: R1R2((r1, r2) -> Alu(And, r1, Reg(r2)))},
		{op: 0x35, form: R1R2((r1, r2) -> Alu(Or, r1, Reg(r2)))},
		{op: 0x36, form: R1R2((r1, r2) -> Alu(Xor, r1, Reg(r2)))},
		// 比較
		{op: 0x40, form: RAdrX((r, ea) -> Compare(Cpa, r, Mem(ea)))},
		{op: 0x41, form: RAdrX((r, ea) -> Compare(Cpl, r, Mem(ea)))},
		{op: 0x44, form: R1R2((r1, r2) -> Compare(Cpa, r1, Reg(r2)))},
		{op: 0x45, form: R1R2((r1, r2) -> Compare(Cpl, r1, Reg(r2)))},
		// シフト
		{op: 0x50, form: RAdrX((r, ea) -> Shift(Sla, r, ea))},
		{op: 0x51, form: RAdrX((r, ea) -> Shift(Sra, r, ea))},
		{op: 0x52, form: RAdrX((r, ea) -> Shift(Sll, r, ea))},
		{op: 0x53, form: RAdrX((r, ea) -> Shift(Srl, r, ea))},
		// 分岐
		{op: 0x61, form: AdrX(ea -> Branch(Jmi, ea))},
		{op: 0x62, form: AdrX(ea -> Branch(Jnz, ea))},
		{op: 0x63, form: AdrX(ea -> Branch(Jze, ea))},
		{op: 0x64, form: AdrX(ea -> Branch(Jump, ea))},
		{op: 0x65, form: AdrX(ea -> Branch(Jpl, ea))},
		{op: 0x66, form: AdrX(ea -> Branch(Jov, ea))},
		// スタック、コール
		{op: 0x70, form: AdrX(ea -> Push(ea))},
		{op: 0x71, form: ROnly(r -> Pop(r))},
		{op: 0x80, form: AdrX(ea -> Call(ea))},
		{op: 0x81, form: NoOperand(Ret)},
		// SVC（F0）は段階 1 では不正命令なので、ここには載せない（testSvcIsIllegalInStage1）
	];

	/** 段階 2 の追加命令の OP（仮置き）。段階 1 では検査しない。 **/
	static final STAGE2_OPS = [0x90, 0x91, 0xA0, 0xA1, 0xA2, 0xA3];

	/** 第 2 ワードの値。0、符号ビットの境目、最大、ふつうの値。 **/
	static final ADRS = [0x0000, 0x7FFF, 0x8000, 0xFFFF, 0x1234];

	static inline function word(op:Int, f1:Int, f2:Int):Word {
		return new Word((op << 8) | (f1 << 4) | f2);
	}

	/** フィールドの値の組（a は第 1 ワードの bit7〜4、b は bit3〜0）。 **/
	static function pairs(aCount:Int, bCount:Int):Array<{a:Int, b:Int}> {
		return [for (a in 0...aCount) for (b in 0...bCount) {a: a, b: b}];
	}

	// --- 定義された命令: 正しい GR の番号 ---

	function testOneWordWithTwoRegisters() {
		for (e in TABLE) {
			switch e.form {
				case R1R2(make):
					for (p in pairs(8, 8)) {
						expectComplete(word(e.op, p.a, p.b), make(p.a, p.b));
					}
				case _:
			}
		}
	}

	/** x = 0 は指標なし。GR0 を指すのではないが、デコードの結果は x = 0 のまま。 **/
	function testTwoWordWithRegisterAndIndex() {
		for (e in TABLE) {
			switch e.form {
				case RAdrX(make):
					for (p in pairs(8, 8)) {
						expectTwoWord(word(e.op, p.a, p.b), adr -> make(p.a, {adr: adr, x: p.b}));
					}
				case _:
			}
		}
	}

	/** 分岐、`PUSH`、`CALL`、`SVC`。r のフィールドは使わないので、8〜15 でも無視する。 **/
	function testTwoWordWithIndexOnlyIgnoresR() {
		for (e in TABLE) {
			switch e.form {
				case AdrX(make):
					for (p in pairs(16, 8)) {
						expectTwoWord(word(e.op, p.a, p.b), adr -> make({adr: adr, x: p.b}));
					}
				case _:
			}
		}
	}

	/** `POP`。x のフィールドは使わないので、8〜15 でも無視する。 **/
	function testOneWordWithROnlyIgnoresX() {
		for (e in TABLE) {
			switch e.form {
				case ROnly(make):
					for (p in pairs(8, 16)) {
						expectComplete(word(e.op, p.a, p.b), make(p.a));
					}
				case _:
			}
		}
	}

	/** `NOP`、`RET`。r と x のフィールドは使わないので、どんな値でも無視する。 **/
	function testNoOperandIgnoresBothFields() {
		for (e in TABLE) {
			switch e.form {
				case NoOperand(inst):
					for (p in pairs(16, 16)) {
						expectComplete(word(e.op, p.a, p.b), inst);
					}
				case _:
			}
		}
	}

	/** build は呼ぶたびに渡した adr で命令を作る。前の呼び出しの adr を引きずらない。 **/
	function testBuildUsesEachAdr() {
		switch Decoder.decode(word(0x10, 1, 2)) {
			case NeedAdr(build):
				Assert.same(Ld(1, Mem({adr: 0x1111, x: 2})), build(0x1111));
				Assert.same(Ld(1, Mem({adr: 0x2222, x: 2})), build(0x2222));
				Assert.same(Ld(1, Mem({adr: 0x1111, x: 2})), build(0x1111));
			case other:
				Assert.fail('expected NeedAdr, got $other');
		}
	}

	// --- 不正命令（CPU 仕様 6.2 節） ---

	/** 使う GR のフィールドの bit3 が 1（番号が 8 以上）なら不正命令。2 ワード長でも第 2 ワードを待たない。 **/
	function testRegisterFieldWithBit3IsIllegal() {
		for (e in TABLE) {
			final bad = switch e.form {
				case R1R2(_) | RAdrX(_): pairs(16, 16).filter(p -> p.a >= 8 || p.b >= 8);
				case AdrX(_): pairs(16, 16).filter(p -> p.b >= 8);
				case ROnly(_): pairs(16, 16).filter(p -> p.a >= 8);
				case NoOperand(_): [];
			}
			for (p in bad) {
				expectIllegal(word(e.op, p.a, p.b));
			}
		}
	}

	/** 命令表にない OP は不正命令。フィールドの値によらない。 **/
	function testUndefinedOpcodesAreIllegal() {
		final defined = [for (e in TABLE) e.op];
		for (op in 0...256) {
			if (defined.contains(op) || STAGE2_OPS.contains(op)) {
				continue;
			}
			for (low in [0x00, 0x12, 0x77, 0x88, 0xFF]) {
				expectIllegal(word(op, low >> 4, low & 0xF));
			}
		}
	}

	/** 段階 1 の `SVC`（F0）は、r と x の値によらず不正命令。2 ワード長として第 2 ワードを待たない。 **/
	function testSvcIsIllegalInStage1() {
		for (p in pairs(16, 16)) {
			expectIllegal(word(0xF0, p.a, p.b));
		}
	}

	// --- 道具 ---

	static function hex(w:Word):String {
		return w.toString();
	}

	function expectComplete(first:Word, expected:Instruction, ?pos:PosInfos) {
		switch Decoder.decode(first) {
			case Complete(inst):
				Assert.same(expected, inst, true, '${hex(first)}', pos);
			case other:
				Assert.fail('${hex(first)}: expected Complete($expected), got $other', pos);
		}
	}

	/** 2 ワード長になること。ADRS のそれぞれを第 2 ワードとして渡し、`expected(adr)` と比べる。 **/
	function expectTwoWord(first:Word, expected:Word->Instruction, ?pos:PosInfos) {
		switch Decoder.decode(first) {
			case NeedAdr(build):
				for (adr in ADRS) {
					Assert.same(expected(adr), build(adr), true, '${hex(first)} ${hex(adr)}', pos);
				}
			case other:
				Assert.fail('${hex(first)}: expected NeedAdr, got $other', pos);
		}
	}

	function expectIllegal(first:Word, ?pos:PosInfos) {
		switch Decoder.decode(first) {
			case Illegal:
				Assert.pass();
			case other:
				Assert.fail('${hex(first)}: expected Illegal, got $other', pos);
		}
	}
}
