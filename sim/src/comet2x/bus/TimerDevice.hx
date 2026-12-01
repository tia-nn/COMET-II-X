package comet2x.bus;

import comet2x.utils.Word;

/**
	タイマー（`0xFF00`、CPU 仕様 5.4 節）。ワンショット方式で、命令の数で数える。
	カウンタは割り込みまでの残りの命令数で、0 なら止まっている。1 から 0 に減ったときにベクタ 8 番の割り込みを要求する。
	同じ命令の中では `tick()` が先に呼ばれ、その後に書き込みが来るので、書き込みと tick の競合は気にしない。
**/
class TimerDevice implements Device {
	public static inline final ADDR = 0xFF00;

	/** 割り込みを要求しているか（`irq_req[8]`）。受領通知（`ack()`）か、0 の書き込みで下りる。 **/
	public var isRequesting(default, null):Bool = false;

	var counter:Word;

	public function new() {
		counter = 0;
	}

	public function owns(addr:Word):Bool {
		return addr == ADDR;
	}

	public function read(addr:Word):Word {
		return counter;
	}

	public function peek(addr:Word):Word {
		return counter;
	}

	/**
		カウンタを `value` にする。動いている途中でも数え直し、出ている要求は残す。
		0 を書くと止まり、出ている要求も下ろす。
	**/
	public function write(addr:Word, value:Word):Void {
		counter = value;
		if (value == 0) {
			isRequesting = false;
		}
	}

	/** 命令の完了、または `HLT` で待っている間の 1 ステップ。カウンタが 0 でなければ 1 減らし、1 から 0 になったら要求を立てる。 **/
	public function tick():Void {
		if (counter == 0) {
			return;
		}
		if (counter == 1) {
			isRequesting = true;
		}
		counter = counter - 1;
	}

	/** 受領通知。要求を下ろす。 **/
	public function ack():Void {
		isRequesting = false;
	}

	/** リセット時の状態（カウンタ 0、要求なし）に戻す。 **/
	public function reset():Void {
		counter = 0;
		isRequesting = false;
	}
}
