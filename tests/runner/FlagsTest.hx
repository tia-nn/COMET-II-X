import comet2x.core.register.Flags;
import comet2x.utils.Word;
import utest.Assert;
import utest.Test;

/**
	`comet2x.core.register.Flags`（FR）のテスト。

	期待値の基準は CPU 仕様 2.2 節:
	- ビット配置: bit4 = PL、bit3 = IF、bit2 = OF、bit1 = SF、bit0 = ZF。
	- bit15〜5 は予約。フリップフロップを持たず、常に 0 として読め、書いた値は捨てる。
	- IPA 仕様の命令が変えるのは OF・SF・ZF だけで、IF と PL は保つ。
	- リセット時は FR = 0。

	トラップへの進入（CPU 仕様 2.5 節の手順 4）の FR は、IF ← 0、PL ← 0 にし、OF・SF・ZF は変えない
	（docs/design/detail/simulator.md 2.7 節の `forTrapEntry()`）。
**/
class FlagsTest extends Test {
	static inline final PL = 0x10;
	static inline final IF = 0x08;
	static inline final OF = 0x04;
	static inline final SF = 0x02;
	static inline final ZF = 0x01;

	function testResetValueIsAllClear() {
		final fr = new Flags(0);
		Assert.isFalse(fr.OF);
		Assert.isFalse(fr.SF);
		Assert.isFalse(fr.ZF);
		Assert.isFalse(fr.IF);
		Assert.isFalse(fr.PL);
		Assert.equals(0x0000, fr.toWord().toUnsigned());
	}

	function testBitPositions() {
		checkFlags(true, false, false, Flags.fromWord(new Word(OF)));
		checkFlags(false, true, false, Flags.fromWord(new Word(SF)));
		checkFlags(false, false, true, Flags.fromWord(new Word(ZF)));
		// IF と PL は OF・SF・ZF に見えない
		checkFlags(false, false, false, Flags.fromWord(new Word(IF | PL)));
	}

	function testIfAndPlBitPositions() {
		final ifOnly = Flags.fromWord(new Word(IF));
		Assert.isTrue(ifOnly.IF);
		Assert.isFalse(ifOnly.PL);
		final plOnly = Flags.fromWord(new Word(PL));
		Assert.isFalse(plOnly.IF);
		Assert.isTrue(plOnly.PL);
		// OF・SF・ZF は IF と PL に見えない
		final arith = Flags.fromWord(new Word(OF | SF | ZF));
		Assert.isFalse(arith.IF);
		Assert.isFalse(arith.PL);
		// 予約ビットは IF と PL に見えない
		final reserved = Flags.fromWord(new Word(0xFFE0));
		Assert.isFalse(reserved.IF);
		Assert.isFalse(reserved.PL);
	}

	function testGettersForAllFiveBitValues() {
		for (v in 0...0x20) {
			checkFlags(v & OF != 0, v & SF != 0, v & ZF != 0, new Flags(v), hex(v));
			Assert.equals(v & IF != 0, new Flags(v).IF, '${hex(v)}: IF');
			Assert.equals(v & PL != 0, new Flags(v).PL, '${hex(v)}: PL');
		}
	}

	function testReservedBitsAreDiscarded() {
		Assert.equals(0x001F, new Flags(0xFFFF).toWord().toUnsigned());
		Assert.equals(0x0000, new Flags(0xFFE0).toWord().toUnsigned());
		Assert.equals(0x0000, Flags.fromWord(new Word(0xFFE0)).toWord().toUnsigned());
		Assert.equals(0x0015, Flags.fromWord(new Word(0xAAB5)).toWord().toUnsigned());
		// Int の範囲の外側のビットも残らない
		Assert.equals(0x0000, new Flags(0x10000).toWord().toUnsigned());
		Assert.equals(0x001F, new Flags(-1).toWord().toUnsigned());
	}

	/** `IRET` でトラップフレームから取り出した値も、予約ビットは捨てる（CPU 仕様 2.2 節、2.6 節）。 **/
	function testRoundTripThroughWord() {
		for (v in 0...0x20) {
			Assert.equals(v, Flags.fromWord(new Flags(v).toWord()).toWord().toUnsigned(), hex(v));
			Assert.equals(v, Flags.fromWord(new Word(v | 0xFFE0)).toWord().toUnsigned(), hex(v | 0xFFE0));
		}
	}

	function testWithArithSetsArithmeticFlags() {
		final base = new Flags(0);
		Assert.equals(0x00, base.withArith(false, false, false).toWord().toUnsigned());
		Assert.equals(OF, base.withArith(true, false, false).toWord().toUnsigned());
		Assert.equals(SF, base.withArith(false, true, false).toWord().toUnsigned());
		Assert.equals(ZF, base.withArith(false, false, true).toWord().toUnsigned());
		Assert.equals(OF | SF | ZF, base.withArith(true, true, true).toWord().toUnsigned());
	}

	/** どの FR から始めても、IF と PL は保ち、OF・SF・ZF は渡した値だけで決まる（前の値は残らない）。 **/
	function testWithArithKeepsIfAndPl() {
		for (before in 0...0x20) {
			for (bits in 0...8) {
				final of = bits & 4 != 0;
				final sf = bits & 2 != 0;
				final zf = bits & 1 != 0;
				final after = new Flags(before).withArith(of, sf, zf);
				final expected = (before & (IF | PL)) | bits;
				final label = 'before=${hex(before)} of=$of sf=$sf zf=$zf';
				Assert.equals(hex(expected), hex(after.toWord().toUnsigned()), label);
				checkFlags(of, sf, zf, after, label);
			}
		}
	}

	function testWithArithDoesNotChangeOriginal() {
		final fr = new Flags(IF | PL | OF);
		final changed = fr.withArith(false, true, true);
		Assert.equals(IF | PL | OF, fr.toWord().toUnsigned());
		Assert.equals(IF | PL | SF | ZF, changed.toWord().toUnsigned());
	}

	/** どの FR から始めても、IF と PL は 0 になり、OF・SF・ZF は保つ。 **/
	function testForTrapEntryClearsIfAndPl() {
		for (before in 0...0x20) {
			final after = new Flags(before).forTrapEntry();
			final label = 'before=${hex(before)}';
			Assert.equals(hex(before & (OF | SF | ZF)), hex(after.toWord().toUnsigned()), label);
			Assert.isFalse(after.IF, '$label: IF');
			Assert.isFalse(after.PL, '$label: PL');
			checkFlags(before & OF != 0, before & SF != 0, before & ZF != 0, after, label);
		}
	}

	/** 予約ビットを含む値から作った FR でも、進入した後の FR に予約ビットは残らない。 **/
	function testForTrapEntryWithReservedBits() {
		Assert.equals(0x0007, Flags.fromWord(new Word(0xFFFF)).forTrapEntry().toWord().toUnsigned());
		Assert.equals(0x0000, Flags.fromWord(new Word(0xFFF8)).forTrapEntry().toWord().toUnsigned());
	}

	function testForTrapEntryDoesNotChangeOriginal() {
		final fr = new Flags(IF | PL | SF);
		final entered = fr.forTrapEntry();
		Assert.equals(IF | PL | SF, fr.toWord().toUnsigned());
		Assert.equals(SF, entered.toWord().toUnsigned());
	}

	// --- 補助 ---

	static function checkFlags(of:Bool, sf:Bool, zf:Bool, actual:Flags, ?label:String, ?pos:haxe.PosInfos) {
		final prefix = label == null ? "" : '$label: ';
		Assert.equals(of, actual.OF, '${prefix}OF', pos);
		Assert.equals(sf, actual.SF, '${prefix}SF', pos);
		Assert.equals(zf, actual.ZF, '${prefix}ZF', pos);
	}

	static function hex(v:Int):String {
		return "0x" + StringTools.hex(v, 4);
	}
}
