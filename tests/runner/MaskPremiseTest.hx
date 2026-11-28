import utest.Assert;
import utest.Test;

/**
	シミュレータ仕様 1.2 節の前提「16ビットの値は演算のたびに`& 0xFFFF`で切り詰めれば、ターゲットによらず同じ結果になる」を、
	テストを動かすターゲット（Node.js）で確かめる。コアには依存しない。
**/
class MaskPremiseTest extends Test {
	function testAddWrapsAt16Bits() {
		Assert.equals(0x0000, (0xFFFF + 1) & 0xFFFF);
		Assert.equals(0x0001, (0xFFFF + 0xFFFF + 3) & 0xFFFF);
	}

	function testSubtractWrapsAt16Bits() {
		Assert.equals(0xFFFF, (0x0000 - 1) & 0xFFFF);
		Assert.equals(0x8000, (0x0000 - 0x8000) & 0xFFFF);
	}

	function testShiftLeftDropsUpperBits() {
		Assert.equals(0x0000, (0x8000 << 1) & 0xFFFF);
		Assert.equals(0xFFFE, (0xFFFF << 1) & 0xFFFF);
		Assert.equals(0x0000, (0xFFFF << 16) & 0xFFFF);
	}

	function testShiftRightOfMaskedValueIsLogical() {
		Assert.equals(0x7FFF, 0xFFFF >> 1);
		Assert.equals(0x0001, 0x8000 >> 15);
	}

	function testSignExtensionFrom16Bits() {
		// 16ビットの値を符号付きとして読むときの定番の形
		Assert.equals(-1, (0xFFFF << 16) >> 16);
		Assert.equals(-32768, (0x8000 << 16) >> 16);
		Assert.equals(32767, (0x7FFF << 16) >> 16);
	}
}
