import CpuRig.hex;
import comet2x.bus.Bus;
import comet2x.bus.PowerDevice;
import utest.Assert;
import utest.Test;

/**
	`comet2x.bus.Bus` と `PowerDevice` のテスト。

	期待値の基準: spec.md 5.2 節（メモリマップ、命令を読める番地）、5.6 節（電源）。
	段階 1、2 では、ディスプレイの領域はデータとして読み書きできるメモリ。予約の番地は、読むと 0、書き込みは捨てる。
**/
class BusTest extends Test {
	function testRamAndDisplayAreaKeepAll16Bits() {
		final bus = new Bus();
		for (addr in [0x0000, 0x0010, 0x7FFF, 0xDFFF, 0xE000, 0xEFFF]) {
			bus.write(addr, 0xA5C3);
			Assert.equals(hex(0xA5C3), hex(bus.read(addr).toUnsigned()), hex(addr));
			Assert.equals(hex(0xA5C3), hex(bus.peek(addr).toUnsigned()), hex(addr));
		}
	}

	/** 書いていない番地は 0。隣の番地に書いても変わらない。 **/
	function testMemoryStartsZeroAndWritesAreIndependent() {
		final bus = new Bus();
		bus.write(0x0100, 0x1111);
		Assert.equals(hex(0x0000), hex(bus.read(0x00FF).toUnsigned()));
		Assert.equals(hex(0x0000), hex(bus.read(0x0101).toUnsigned()));
		Assert.equals(hex(0x0000), hex(bus.read(0xDFFE).toUnsigned()));
	}

	/** 装置がなければ、0xF000〜0xFFFF はすべて予約。 **/
	function testDeviceAreaWithoutDevicesIsReserved() {
		final bus = new Bus();
		for (addr in [0xF000, 0xFF01, 0xFFFF]) {
			bus.write(addr, 0x1234);
			Assert.equals(hex(0x0000), hex(bus.read(addr).toUnsigned()), hex(addr));
		}
	}

	/** 電源の番地だけが電源につながる。予約の番地への書き込みでは電源は切れない。 **/
	function testPowerIsOnlyAtFF01() {
		final power = new PowerDevice();
		final bus = new Bus([power]);
		for (addr in [0xF000, 0xFEFF, 0xFF02, 0xFFFF, 0xEF01, 0xDF01]) {
			bus.write(addr, 0x0001);
			Assert.isFalse(power.isOff, hex(addr));
		}
		bus.write(0xFF01, 0x01FF);
		Assert.isTrue(power.isOff);
		Assert.equals(0xFF, power.exitCode);
	}

	/** 電源を読むと 0。電源オフの後も同じ。 **/
	function testPowerReadsZero() {
		final power = new PowerDevice();
		final bus = new Bus([power]);
		Assert.equals(hex(0x0000), hex(bus.read(0xFF01).toUnsigned()));
		bus.write(0xFF01, 0x0042);
		Assert.equals(hex(0x0000), hex(bus.read(0xFF01).toUnsigned()));
		Assert.equals(hex(0x0000), hex(bus.peek(0xFF01).toUnsigned()));
	}

	function testPowerInitialStateAndReset() {
		final power = new PowerDevice();
		Assert.isFalse(power.isOff);
		Assert.equals(0, power.exitCode);
		power.write(0xFF01, 0x0107);
		Assert.isTrue(power.isOff);
		Assert.equals(0x07, power.exitCode);
		power.reset();
		Assert.isFalse(power.isOff);
		Assert.equals(0, power.exitCode);
	}

	/** 命令を読めるのは 0x0000〜0xDFFF だけ（`addr[15:13] != 3'b111`）。 **/
	function testFetchableAddresses() {
		final bus = new Bus();
		for (addr in [0x0000, 0x0010, 0x8000, 0xDFFE, 0xDFFF]) {
			Assert.isTrue(bus.isFetchable(addr), hex(addr));
		}
		for (addr in [0xE000, 0xEFFF, 0xF000, 0xFF01, 0xFFFF]) {
			Assert.isFalse(bus.isFetchable(addr), hex(addr));
		}
	}
}
