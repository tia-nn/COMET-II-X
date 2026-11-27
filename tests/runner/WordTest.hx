import comet2x.utils.Word;
import haxe.Exception;
import haxe.PosInfos;
import utest.Assert;
import utest.Test;

/**
	`comet2x.utils.Word` のテスト。

	期待値の基準:
	- 加減算の結果と OF: IPA 仕様の算術・論理加減算（ipa-casl2.md 1.2 節）。値は 16 ビットで回り込む（spec.md 1.4 節、1.5 節）。
	- シフト: spec.md 6.4 節。「1 ビットシフトを n 回繰り返したもの」という定義を、このテストの中に素直に書いて比べる。
	- 型の変換や文字列化など、仕様にない部分: Word.hx のドキュメントコメントに書かれた約束。
**/
class WordTest extends Test {
	// 境界になりやすい値
	static final VALUES = [
		0x0000, 0x0001, 0x0002, 0x4000, 0x7FFE, 0x7FFF, 0x8000, 0x8001, 0xC001, 0xFFFE, 0xFFFF, 0x5555, 0xAAAA, 0x1234
	];

	// シフト数。0、15〜17 の前後、大きい値（符号付きで読むと負になるものも）
	static final SHIFT_COUNTS = [for (n in 0...21) n].concat([31, 32, 0x00FF, 0x7FFF, 0x8000, 0xFFFF]);

	// --- 値の範囲 ---

	function testConstructorMasksTo16Bits() {
		Assert.equals(0x0000, new Word(0x10000).toUnsigned());
		Assert.equals(0xFFFF, new Word(-1).toUnsigned());
		Assert.equals(0x8000, new Word(-0x8000).toUnsigned());
		Assert.equals(0x2345, new Word(0x12345).toUnsigned());
	}

	function testFromIntMasksTo16Bits() {
		final a:Word = 0x1FFFF;
		final b:Word = -2;
		Assert.equals(0xFFFF, a.toUnsigned());
		Assert.equals(0xFFFE, b.toUnsigned());
	}

	function testToSigned() {
		Assert.equals(0, new Word(0x0000).toSigned());
		Assert.equals(1, new Word(0x0001).toSigned());
		Assert.equals(32767, new Word(0x7FFF).toSigned());
		Assert.equals(-32768, new Word(0x8000).toSigned());
		Assert.equals(-1, new Word(0xFFFF).toSigned());
	}

	function testBit() {
		final w = new Word(0x8001);
		Assert.isTrue(w.bit(15));
		Assert.isTrue(w.bit(0));
		for (i in 1...15) {
			Assert.isFalse(w.bit(i), 'bit $i');
		}
	}

	function testToString() {
		Assert.equals("0x00FF", new Word(0x00FF).toString());
		Assert.equals("ABCD", new Word(0xABCD).toString(""));
		Assert.equals("0x12 34", new Word(0x1234).toString("0x", " "));
	}

	function testBitArray() {
		Assert.same([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], new Word(0x8001).toBitArray());
		for (v in VALUES) {
			Assert.equals(v, Word.fromBitArray(new Word(v).toBitArray()).toUnsigned(), hex(v));
		}
		// 0 以外は 1 とみなす
		Assert.equals(0xC000, Word.fromBitArray([2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).toUnsigned());
	}

	function testFromBitArrayRejectsWrongLength() {
		Assert.raises(() -> Word.fromBitArray([for (_ in 0...15) 0]), Exception);
		Assert.raises(() -> Word.fromBitArray([for (_ in 0...17) 0]), Exception);
	}

	// --- 値だけを返す演算子（16 ビットで回り込む） ---

	function testAddSubWrap() {
		Assert.equals(0x0000, (new Word(0xFFFF) + new Word(1)).toUnsigned());
		Assert.equals(0xFFFE, (new Word(0xFFFF) + new Word(0xFFFF)).toUnsigned());
		Assert.equals(0xFFFF, (new Word(0) - new Word(1)).toUnsigned());
		Assert.equals(0x8000, (new Word(0) - new Word(0x8000)).toUnsigned());
	}

	function testMixingIntGivesWord() {
		final w = new Word(0xFFFF);
		Assert.equals(0x0000, (w + 1).toUnsigned());
		Assert.equals(0x0002, (1 - w).toUnsigned());
		// Int 側も切り詰められる
		Assert.equals(0xFFFE, (w + 0x1FFFF).toUnsigned());
	}

	function testBitwise() {
		final a = new Word(0xF0F0);
		final b = new Word(0xFF00);
		Assert.equals(0xF000, (a & b).toUnsigned());
		Assert.equals(0xFFF0, (a | b).toUnsigned());
		Assert.equals(0x0FF0, (a ^ b).toUnsigned());
		Assert.equals(0x0F0F, (~a).toUnsigned());
		Assert.equals(0xFFFF, (~new Word(0)).toUnsigned());
	}

	function testComparisonIsUnsigned() {
		final big = new Word(0x8000);
		final small = new Word(0x7FFF);
		Assert.isTrue(big > small);
		Assert.isTrue(big >= small);
		Assert.isFalse(big < small);
		Assert.isFalse(big <= small);
		Assert.isTrue(new Word(0xFFFF) == new Word(-1));
		Assert.isTrue(new Word(0xFFFF) != new Word(0xFFFE));
		Assert.isTrue(new Word(5) <= new Word(5));
		Assert.isTrue(new Word(5) >= new Word(5));
	}

	// --- OF を伴う加減算（ipa-casl2.md 1.2 節） ---

	function testAddArithmetic() {
		checkResult(0x0002, false, w(0x0001).addArithmetic(w(0x0001)));
		checkResult(0x8000, true, w(0x7FFF).addArithmetic(w(0x0001))); // 32767 + 1
		checkResult(0x7FFF, true, w(0x8000).addArithmetic(w(0xFFFF))); // -32768 + -1
		checkResult(0x0000, true, w(0x8000).addArithmetic(w(0x8000))); // -32768 + -32768
		checkResult(0x0000, false, w(0xFFFF).addArithmetic(w(0x0001))); // -1 + 1
		checkResult(0xFFFE, false, w(0xFFFF).addArithmetic(w(0xFFFF))); // -1 + -1
		checkResult(0xFFFF, false, w(0x7FFF).addArithmetic(w(0x8000))); // 32767 + -32768
	}

	function testSubArithmetic() {
		checkResult(0x0000, false, w(0x0001).subArithmetic(w(0x0001)));
		checkResult(0x7FFF, true, w(0x8000).subArithmetic(w(0x0001))); // -32768 - 1
		checkResult(0x8000, true, w(0x7FFF).subArithmetic(w(0xFFFF))); // 32767 - -1
		checkResult(0x8000, true, w(0x0000).subArithmetic(w(0x8000))); // 0 - -32768
		checkResult(0x8000, false, w(0xFFFF).subArithmetic(w(0x7FFF))); // -1 - 32767
		checkResult(0xFFFF, false, w(0x0000).subArithmetic(w(0x0001))); // 0 - 1
	}

	function testAddLogical() {
		checkResult(0x8000, false, w(0x7FFF).addLogical(w(0x0001)));
		checkResult(0x0000, true, w(0xFFFF).addLogical(w(0x0001)));
		checkResult(0xFFFE, true, w(0xFFFF).addLogical(w(0xFFFF)));
		checkResult(0xFFFF, false, w(0xFFFF).addLogical(w(0x0000)));
	}

	function testSubLogical() {
		checkResult(0x0000, false, w(0x0001).subLogical(w(0x0001)));
		checkResult(0xFFFF, true, w(0x0000).subLogical(w(0x0001)));
		checkResult(0x0001, true, w(0x0000).subLogical(w(0xFFFF)));
		checkResult(0x7FFF, false, w(0xFFFF).subLogical(w(0x8000)));
	}

	/** 加減算を、値の組み合わせすべてについて、Int で計算した期待値と比べる。 **/
	function testAddSubAgainstIntReference() {
		for (a in VALUES) {
			for (b in VALUES) {
				final sa = signed(a);
				final sb = signed(b);
				final label = '${hex(a)}, ${hex(b)}';
				checkResult((sa + sb) & 0xFFFF, sa + sb < -32768 || sa + sb > 32767, w(a).addArithmetic(w(b)), 'ADDA $label');
				checkResult((sa - sb) & 0xFFFF, sa - sb < -32768 || sa - sb > 32767, w(a).subArithmetic(w(b)), 'SUBA $label');
				checkResult((a + b) & 0xFFFF, a + b > 0xFFFF, w(a).addLogical(w(b)), 'ADDL $label');
				checkResult((a - b) & 0xFFFF, a - b < 0, w(a).subLogical(w(b)), 'SUBL $label');
			}
		}
	}

	// --- シフト（spec.md 6.4 節） ---

	/** 1 ビットシフトを n 回繰り返した結果と、すべての組み合わせで一致する。 **/
	function testShiftsMatchRepeatedOneBitShift() {
		for (v in VALUES) {
			for (n in SHIFT_COUNTS) {
				final label = '${hex(v)} by $n';
				final x = w(v);
				final c = w(n);
				final sla = repeatShift(Sla, v, n);
				final sra = repeatShift(Sra, v, n);
				final sll = repeatShift(Sll, v, n);
				final srl = repeatShift(Srl, v, n);
				checkResult(sla.value, sla.of, x.sla(c), 'SLA $label');
				checkResult(sra.value, sra.of, x.sra(c), 'SRA $label');
				checkResult(sll.value, sll.of, x.sll(c), 'SLL $label');
				checkResult(srl.value, srl.of, x.srl(c), 'SRL $label');
			}
		}
	}

	function testShiftByZeroKeepsValueAndClearsOf() {
		for (v in VALUES) {
			checkResult(v, false, w(v).sla(w(0)), 'SLA ${hex(v)}');
			checkResult(v, false, w(v).sra(w(0)), 'SRA ${hex(v)}');
			checkResult(v, false, w(v).sll(w(0)), 'SLL ${hex(v)}');
			checkResult(v, false, w(v).srl(w(0)), 'SRL ${hex(v)}');
		}
	}

	/** spec.md 6.4 節の、n = 16 と n ≥ 17 で OF が違う場合。 **/
	function testShiftBoundaryAt16And17() {
		// SLL: 16 回目に押し出されるのは元の bit0、17 回目以降は 0
		checkResult(0x0000, true, w(0x0001).sll(w(16)));
		checkResult(0x0000, false, w(0x0001).sll(w(17)));
		checkResult(0x0000, false, w(0xFFFF).sll(w(0xFFFF)));
		// SRL: 16 回目に押し出されるのは元の bit15、17 回目以降は 0
		checkResult(0x0000, true, w(0x8000).srl(w(16)));
		checkResult(0x0000, false, w(0x8000).srl(w(17)));
		checkResult(0x0000, false, w(0xFFFF).srl(w(0xFFFF)));
		// SRA: 16 回以上ずらすと全ビットが符号になり、押し出されるのも符号
		checkResult(0xFFFF, true, w(0x8000).sra(w(16)));
		checkResult(0xFFFF, true, w(0x8000).sra(w(17)));
		checkResult(0xFFFF, true, w(0x8000).sra(w(0xFFFF)));
		checkResult(0x0000, true, w(0x7FFF).sra(w(15))); // 最後に押し出されるのは bit14
		checkResult(0x0000, false, w(0x7FFF).sra(w(16)));
		// SLA: bit15 は保つ。15 回目に押し出されるのは元の bit0、16 回目以降は 0
		checkResult(0x4000, false, w(0x0001).sla(w(14)));
		checkResult(0x0000, true, w(0x0001).sla(w(15)));
		checkResult(0x0000, false, w(0x0001).sla(w(16)));
		checkResult(0x8000, false, w(0xFFFF).sla(w(16)));
		checkResult(0x8000, false, w(0xFFFF).sla(w(0xFFFF)));
	}

	function testShiftOneBit() {
		checkResult(0x8000, true, w(0xC000).sla(w(1))); // bit15 を保ち、bit14 が押し出される
		checkResult(0x0000, true, w(0x4000).sla(w(1)));
		checkResult(0xC000, false, w(0x8000).sra(w(1))); // bit14 に bit15 が入る
		checkResult(0x0000, true, w(0x0001).sra(w(1)));
		checkResult(0x0000, true, w(0x8000).sll(w(1)));
		checkResult(0x4000, false, w(0x8000).srl(w(1)));
	}

	/** 演算子は、対応する関数の値と同じ。 **/
	function testShiftOperatorsMatchFunctions() {
		for (v in VALUES) {
			for (n in SHIFT_COUNTS) {
				final label = '${hex(v)} by $n';
				Assert.equals(w(v).sll(w(n)).value.toUnsigned(), (w(v) << w(n)).toUnsigned(), '<< $label');
				Assert.equals(w(v).sra(w(n)).value.toUnsigned(), (w(v) >> w(n)).toUnsigned(), '>> $label');
				Assert.equals(w(v).srl(w(n)).value.toUnsigned(), (w(v) >>> w(n)).toUnsigned(), '>>> $label');
			}
		}
	}

	// --- 補助 ---

	static inline function w(v:Int):Word {
		return new Word(v);
	}

	static function signed(v:Int):Int {
		return v >= 0x8000 ? v - 0x10000 : v;
	}

	static function hex(v:Int):String {
		return "0x" + StringTools.hex(v, 4);
	}

	static function checkResult(value:Int, overflow:Bool, actual:WordResult, ?label:String, ?pos:PosInfos) {
		final prefix = label == null ? "" : '$label: ';
		Assert.equals(hex(value), hex(actual.value.toUnsigned()), '${prefix}value', pos);
		Assert.equals(overflow, actual.overflow, '${prefix}OF', pos);
	}

	/** spec.md 6.4 節の 1 ビットシフトを n 回繰り返す。n = 0 なら OF = 0。 **/
	static function repeatShift(kind:ShiftKind, value:Int, count:Int):{value:Int, of:Bool} {
		var v = value;
		var of = false;
		for (_ in 0...count) {
			switch (kind) {
				case Sla:
					of = (v >> 14) & 1 == 1;
					v = (v & 0x8000) | ((v << 1) & 0x7FFF);
				case Sra:
					of = v & 1 == 1;
					v = (v & 0x8000) | (v >> 1);
				case Sll:
					of = (v >> 15) & 1 == 1;
					v = (v << 1) & 0xFFFF;
				case Srl:
					of = v & 1 == 1;
					v = v >> 1;
			}
		}
		return {value: v, of: of};
	}
}

private enum ShiftKind {
	Sla;
	Sra;
	Sll;
	Srl;
}
