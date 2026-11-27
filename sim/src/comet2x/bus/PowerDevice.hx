package comet2x.bus;

import comet2x.utils.Word;

/**
	電源（`0xFF01`、spec.md 5.6 節）。
	書き込むと電源オフになり、書いた値の下位 8 ビットを終了コードにする。読むと 0。
**/
class PowerDevice implements Device {
	public static inline final ADDR = 0xFF01;

	/** 電源オフになったか。CPU は、これを見て停止する。 **/
	public var isOff(default, null):Bool = false;

	/** 終了コード（0〜255）。電源オフになる前は 0。 **/
	public var exitCode(default, null):Int = 0;

	public function new() {}

	public function owns(addr:Word):Bool {
		return addr == ADDR;
	}

	public function read(addr:Word):Word {
		return 0;
	}

	public function peek(addr:Word):Word {
		return 0;
	}

	public function write(addr:Word, value:Word):Void {
		isOff = true;
		exitCode = value.toUnsigned() & 0xFF;
	}

	/** 電源を入れた状態に戻す。 **/
	public function reset() {
		isOff = false;
		exitCode = 0;
	}
}
