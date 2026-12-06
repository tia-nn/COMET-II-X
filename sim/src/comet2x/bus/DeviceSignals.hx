package comet2x.bus;

import comet2x.core.Signals;

/**
	`Signals` の実装。タイマーと電源をつなぐ（docs/design/detail/simulator.md 2.9 節）。
	段階 7 の装置（ベクタ 9〜15）は、ここに足す。
**/
class DeviceSignals implements Signals {
	/** タイマーのベクタ番号（CPU 仕様 5.5 節）。 **/
	public static inline final VECTOR_TIMER = 8;

	final timer:TimerDevice;
	final power:PowerDevice;

	public function new(timer:TimerDevice, power:PowerDevice) {
		this.timer = timer;
		this.power = power;
	}

	public function tick():Void {
		timer.tick();
	}

	/**
		電源がオフなら -1 を返す。電源オフの後に割り込みへ進入しない（CPU 仕様 5.6 節）ことを、`Cpu` に電源を知らせずに表すため。
	**/
	public function irqRequest():Int {
		if (power.isOff) {
			return -1;
		}
		return timer.isRequesting ? VECTOR_TIMER : -1;
	}

	public function ack(vector:Int):Void {
		if (vector == VECTOR_TIMER) {
			timer.ack();
		}
	}

	/**
		装置が出している要求を、ビット n がベクタ n（8〜15）になるビット列で返す。
		`irqRequest()` と違い、電源オフでも隠さない（`Machine.getIrqRequests()` が使う）。
	**/
	public function getIrqRequests():Int {
		return timer.isRequesting ? 1 << VECTOR_TIMER : 0;
	}
}
