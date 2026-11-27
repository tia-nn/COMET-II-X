package comet2x.bus;

import comet2x.utils.Word;

/** RAM（とディスプレイの領域）の中身。番地の範囲は検査しない（振り分けは `Bus` が行う）。 **/
abstract Ram(Array<Word>) {
	/** @param size ワード数。中身はすべて 0 で始まる **/
	public function new(size:Int) {
		this = [];
		for (i in 0...size) {
			this.push(new Word(0));
		}
	}

	public function clear():Void {
		for (i in 0...this.length) {
			this[i] = new Word(0);
		}
	}

	public inline function read(addr:Word):Word {
		return this[addr.toUnsigned()];
	}

	public inline function write(addr:Word, value:Word):Void {
		this[addr.toUnsigned()] = value.toUnsigned();
	}
}
