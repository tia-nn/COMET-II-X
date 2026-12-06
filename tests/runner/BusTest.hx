import CpuRig.hex;
import comet2x.bus.Bus;
import comet2x.bus.Device;
import comet2x.bus.PowerDevice;
import comet2x.utils.Word;
import utest.Assert;
import utest.Test;

/**
	`comet2x.bus.Bus` と `PowerDevice` のテスト。

	期待値の基準: CPU 仕様 5.2 節（メモリマップ、命令を読める番地）、CPU 仕様 5.6 節（電源）。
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

	/**
		`peek` は副作用を起こさずに読む（docs/design/basic/simulator.md 1 章の `peekMemory`、3.9 節）。
		読むと状態が変わる装置でも、装置の `peek` を使い、`read` は呼ばない。
	**/
	function testPeekUsesDevicePeek() {
		final device = new CountingDevice(0xF100);
		final bus = new Bus([device]);
		Assert.equals(hex(0x0042), hex(bus.peek(0xF100).toUnsigned()));
		Assert.equals(0, device.reads, "peek must not call read");
		Assert.equals(hex(0x0042), hex(bus.read(0xF100).toUnsigned()));
		Assert.equals(1, device.reads);
	}

	/** 番地を持つと答えた最初の装置に渡す（`Device` の約束）。後の装置には届かない。 **/
	function testFirstOwningDeviceWins() {
		final first = new CountingDevice(0xF100);
		final second = new CountingDevice(0xF100);
		final bus = new Bus([first, second]);
		bus.read(0xF100);
		bus.write(0xF100, 0x1234);
		Assert.equals(1, first.reads);
		Assert.equals(1, first.writes);
		Assert.equals(0, second.reads);
		Assert.equals(0, second.writes);
	}

	/** RAM とディスプレイの領域の読み書きは、装置へ渡さない。 **/
	function testMemoryAreaDoesNotReachDevices() {
		final device = new CountingDevice(0x0100, true);
		final bus = new Bus([device]);
		bus.write(0x0100, 0x1234);
		Assert.equals(hex(0x1234), hex(bus.read(0x0100).toUnsigned()));
		bus.write(0xE100, 0x5678);
		Assert.equals(hex(0x5678), hex(bus.read(0xE100).toUnsigned()));
		Assert.equals(0, device.reads + device.writes);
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

/** 読み書きを数える装置。`read` と `peek` は 0x0042 を返す。 **/
private class CountingDevice implements Device {
	public var reads(default, null) = 0;
	public var writes(default, null) = 0;

	final addr:Int;
	final ownsAll:Bool;

	/** @param ownsAll true なら、どの番地も持つと答える（装置の領域の外へ渡されないことを確かめるため） **/
	public function new(addr:Int, ownsAll = false) {
		this.addr = addr;
		this.ownsAll = ownsAll;
	}

	public function owns(a:Word):Bool {
		return ownsAll || a.toUnsigned() == addr;
	}

	public function read(a:Word):Word {
		reads++;
		return 0x0042;
	}

	public function peek(a:Word):Word {
		return 0x0042;
	}

	public function write(a:Word, value:Word):Void {
		writes++;
	}
}
