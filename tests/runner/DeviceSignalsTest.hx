import comet2x.bus.DeviceSignals;
import comet2x.bus.PowerDevice;
import comet2x.bus.TimerDevice;
import utest.Assert;
import utest.Test;

/**
	`comet2x.bus.DeviceSignals` のテスト。

	期待値の基準:
	- docs/design/detail/simulator.md 2.9 節: `tick` はタイマーへ、`ack(8)` はタイマーの要求の取り下げへ渡す。
	  `irqRequest()` は出ている要求のうち最も小さいベクタ番号で、なければ -1。電源がオフなら -1。
	  `Machine.getIrqRequests()` 用の要求のビット列（ビット n がベクタ n）は、電源で隠さない。
	- CPU 仕様 5.5 節: タイマーはベクタ 8 番。
**/
class DeviceSignalsTest extends Test {
	static inline final TIMER = 0xFF00;
	static inline final POWER = 0xFF01;

	var timer:TimerDevice;
	var power:PowerDevice;
	var signals:DeviceSignals;

	function setup() {
		timer = new TimerDevice();
		power = new PowerDevice();
		signals = new DeviceSignals(timer, power);
	}

	function testNoRequestInitially() {
		Assert.equals(-1, signals.irqRequest());
		Assert.equals(0, signals.getIrqRequests());
	}

	/** `tick` はタイマーへ届く。 **/
	function testTickReachesTimer() {
		timer.write(TIMER, 3);
		signals.tick();
		Assert.equals(2, timer.read(TIMER).toUnsigned());
		signals.tick();
		signals.tick();
		Assert.isTrue(timer.isRequesting);
	}

	/** タイマーが満了すると、ベクタ 8 番の要求が出る。 **/
	function testTimerRequestIsVector8() {
		timer.write(TIMER, 1);
		signals.tick();
		Assert.equals(8, signals.irqRequest());
		Assert.equals(1 << 8, signals.getIrqRequests());
	}

	/** `ack(8)` でタイマーの要求が下りる。 **/
	function testAck8ClearsTimerRequest() {
		timer.write(TIMER, 1);
		signals.tick();
		signals.ack(8);
		Assert.isFalse(timer.isRequesting);
		Assert.equals(-1, signals.irqRequest());
		Assert.equals(0, signals.getIrqRequests());
	}

	/** ほかのベクタの受領通知では、タイマーの要求は下りない。 **/
	function testOtherAckKeepsTimerRequest() {
		timer.write(TIMER, 1);
		signals.tick();
		for (v in [0, 4, 9, 15]) {
			signals.ack(v);
			Assert.isTrue(timer.isRequesting, 'ack($v)');
			Assert.equals(8, signals.irqRequest(), 'ack($v)');
		}
	}

	/** 電源がオフなら `irqRequest()` は -1。要求のビット列は隠さない。 **/
	function testPowerOffHidesRequestFromCpuOnly() {
		timer.write(TIMER, 1);
		signals.tick();
		power.write(POWER, 0);
		Assert.isTrue(power.isOff);
		Assert.equals(-1, signals.irqRequest());
		Assert.equals(1 << 8, signals.getIrqRequests());
		Assert.isTrue(timer.isRequesting);
	}

	/** 電源がオフでも、要求が出ていなければビット列は 0。 **/
	function testPowerOffWithoutRequest() {
		power.write(POWER, 0);
		Assert.equals(-1, signals.irqRequest());
		Assert.equals(0, signals.getIrqRequests());
	}
}
