package comet2x.core.register;

import comet2x.utils.Word;

/** FR。bit4〜0（PL、IF、OF、SF、ZF）だけを持ち、予約ビットは作るときに捨てる（spec.md 2.2 節）。 **/
abstract Flags(Int) {
	public inline function new(v:Int) {
		this = v & 0x1F;
	}

	public var OF(get, never):Bool;
	public var SF(get, never):Bool;
	public var ZF(get, never):Bool;

	inline function get_OF() {
		return this & 0x04 != 0;
	}

	inline function get_SF() {
		return this & 0x02 != 0;
	}

	inline function get_ZF() {
		return this & 0x01 != 0;
	}

	/**
		IPA の命令が FR を変えるときの唯一の入口。IF と PL は保つ（spec.md 2.2 節）。
		@return 新しい FR。元の値は変えない
	**/
	public inline function withArith(of:Bool, sf:Bool, zf:Bool):Flags
		return new Flags((this & 0x18) | (of ? 4 : 0) | (sf ? 2 : 0) | (zf ? 1 : 0));

	public inline function toWord():Word
		return new Word(this);

	public static inline function fromWord(w:Word):Flags
		return new Flags(w.toUnsigned());
}
