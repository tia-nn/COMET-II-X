package comet2x.bus;

import comet2x.utils.Word;

/**
	番地のデコード（spec.md 5.2 節）。

	| 番地 | 振り分け先 |
	|---|---|
	| `0x0000`〜`0xDFFF` | RAM |
	| `0xE000`〜`0xEFFF` | ディスプレイ。段階 1、2 ではまだないので、RAM と同じく読み書きできるメモリにする |
	| `0xF000`〜`0xFFFF` | 装置レジスタ。`devices` のうち番地を持つ装置へ渡す。どれも持たなければ予約で、読むと 0、書き込みは捨てる |
**/
class Bus {
	/** RAM とディスプレイの領域の大きさ（`0x0000`〜`0xEFFF`）。 **/
	public static inline final MEMORY_SIZE = 0xF000;

	final memory:Ram;
	final devices:Array<Device>;

	/** @param devices 装置レジスタの領域につなぐ装置 **/
	public function new(?devices:Array<Device>) {
		memory = new Ram(MEMORY_SIZE);
		this.devices = devices ?? [];
	}

	/** RAM とディスプレイの領域をすべて 0 にする。装置には触れない。 **/
	public function clearMemory():Void {
		memory.clear();
	}

	public function read(addr:Word):Word {
		if (isDeviceRegister(addr)) {
			final device = deviceAt(addr);
			return device == null ? 0 : device.read(addr);
		}
		return memory.read(addr);
	}

	/** 副作用を起こさずに読む。 **/
	public function peek(addr:Word):Word {
		if (isDeviceRegister(addr)) {
			final device = deviceAt(addr);
			return device == null ? 0 : device.peek(addr);
		}
		return memory.read(addr);
	}

	public function write(addr:Word, value:Word) {
		if (isDeviceRegister(addr)) {
			final device = deviceAt(addr);
			if (device != null) {
				device.write(addr, value);
			}
			return;
		}
		memory.write(addr, value);
	}

	/**
		命令を読める番地か。`0xE000`〜`0xFFFF`（`addr[15:13] == 3'b111`）から命令を読むと不正命令になる（spec.md 5.2 節、6.2 節）。
	**/
	public function isFetchable(addr:Word):Bool {
		return addr.toUnsigned() >> 13 != 0x7;
	}

	static inline function isDeviceRegister(addr:Word):Bool {
		return addr.toUnsigned() >> 12 == 0xF;
	}

	function deviceAt(addr:Word):Null<Device> {
		for (device in devices) {
			if (device.owns(addr)) {
				return device;
			}
		}
		return null;
	}
}
