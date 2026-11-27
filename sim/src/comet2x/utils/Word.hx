package comet2x.utils;

import haxe.Exception;
import haxe.ds.ReadOnlyArray;

/**
	COMET II の 1 ワード（16 ビット）。

	中の値は常に 0〜0xFFFF に収まる（spec.md 1.5 節）。

	- Int からは暗黙に変換できる。変換するときに `& 0xFFFF` で切り詰める（`@:from`）。
	  そのため `w + 1`、`1 - w`、`w >> 1` のように Int を混ぜても、演算は Word の演算子が使われ、結果も Word になる。
	- Word から Int へは暗黙に変換しない。`toUnsigned()` か `toSigned()` で、どちらの読み方かを明示して取り出す。
	- 演算子は値だけを返す。OF が必要なときは、`addArithmetic` などの、結果と OF の組（`WordResult`）を返す関数を使う。
**/
abstract Word(Int) {
	public inline function new(value:Int) {
		this = value & 0xFFFF;
	}

	@:from static inline function fromInt(value:Int):Word {
		return new Word(value);
	}

	/** 符号なしとして読む（0〜65535）。 **/
	public inline function toUnsigned():Int {
		return this;
	}

	/**
		2 の補数の符号付きとして読む（-32768〜32767）。
		`(this << 16) >> 16` は Int が 32 ビットのターゲットでしか動かない（Python などでは正の数のまま）ため、比較で書く。
	**/
	public inline function toSigned():Int {
		return this >= 0x8000 ? this - 0x10000 : this;
	}

	/** bit（15〜0）が 1 か。 **/
	public inline function bit(index:Int):Bool {
		return (this >> index) & 1 == 1;
	}

	/**
		16 進 4 桁の文字列（大文字）。
		@param byteSeparator 上位と下位のバイトの間に入れる文字列
	**/
	public function toString(prefix:String = "0x", byteSeparator:String = ""):String {
		return prefix + StringTools.hex(this >> 8, 2) + byteSeparator + StringTools.hex(this & 0xFF, 2);
	}

	/** bit15 から bit0 の順に、0 か 1 を並べた配列。 **/
	public function toBitArray():Array<Int> {
		return [for (i in 0...16) bit(15 - i) ? 1 : 0];
	}

	/**
		`toBitArray()` の逆。0 以外の要素を 1 とみなす。
		@throws haxe.Exception `bits` の長さが 16 でないとき
	**/
	public static function fromBitArray(bits:ReadOnlyArray<Int>):Word {
		if (bits.length != 16) {
			throw new Exception("bits must have 16 elements");
		}
		var value = 0;
		for (i in 0...16) {
			if (bits[i] != 0) {
				value |= 1 << (15 - i);
			}
		}
		return new Word(value);
	}

	// 値だけを返す演算子。結果は 16 ビットで回り込む

	@:op(A + B) static inline function add(a:Word, b:Word):Word {
		return new Word(a.toUnsigned() + b.toUnsigned());
	}

	@:op(A - B) static inline function sub(a:Word, b:Word):Word {
		return new Word(a.toUnsigned() - b.toUnsigned());
	}

	@:op(A & B) static inline function and(a:Word, b:Word):Word {
		return new Word(a.toUnsigned() & b.toUnsigned());
	}

	@:op(A | B) static inline function or(a:Word, b:Word):Word {
		return new Word(a.toUnsigned() | b.toUnsigned());
	}

	@:op(A ^ B) static inline function xor(a:Word, b:Word):Word {
		return new Word(a.toUnsigned() ^ b.toUnsigned());
	}

	@:op(~A) static inline function not(a:Word):Word {
		return new Word(~a.toUnsigned());
	}

	/** `SLL` の結果。 **/
	@:op(A << B) static inline function shiftLeft(a:Word, count:Word):Word {
		return a.sll(count).value;
	}

	/** `SRA` の結果（算術シフト）。 **/
	@:op(A >> B) static inline function shiftRightArithmetic(a:Word, count:Word):Word {
		return a.sra(count).value;
	}

	/** `SRL` の結果（論理シフト）。 **/
	@:op(A >>> B) static inline function shiftRightLogical(a:Word, count:Word):Word {
		return a.srl(count).value;
	}

	// 比較は符号なし。符号付きで比べるときは toSigned() どうしを比べる

	@:op(A == B) static inline function eq(a:Word, b:Word):Bool {
		return a.toUnsigned() == b.toUnsigned();
	}

	@:op(A != B) static inline function ne(a:Word, b:Word):Bool {
		return a.toUnsigned() != b.toUnsigned();
	}

	@:op(A < B) static inline function lt(a:Word, b:Word):Bool {
		return a.toUnsigned() < b.toUnsigned();
	}

	@:op(A <= B) static inline function le(a:Word, b:Word):Bool {
		return a.toUnsigned() <= b.toUnsigned();
	}

	@:op(A > B) static inline function gt(a:Word, b:Word):Bool {
		return a.toUnsigned() > b.toUnsigned();
	}

	@:op(A >= B) static inline function ge(a:Word, b:Word):Bool {
		return a.toUnsigned() >= b.toUnsigned();
	}

	// OF を伴う演算（ipa-casl2.md 1.2 節、spec.md 6.4 節）

	/** `ADDA` の加算。OF は、結果が -32768〜32767 を外れたとき 1。 **/
	public function addArithmetic(rhs:Word):WordResult {
		final sum = toSigned() + rhs.toSigned();
		return {value: sum, overflow: sum < -32768 || sum > 32767};
	}

	/** `SUBA` の減算。OF は、結果が -32768〜32767 を外れたとき 1。 **/
	public function subArithmetic(rhs:Word):WordResult {
		final diff = toSigned() - rhs.toSigned();
		return {value: diff, overflow: diff < -32768 || diff > 32767};
	}

	/** `ADDL` の加算。OF は、結果が 0〜65535 を外れたとき 1。 **/
	public function addLogical(rhs:Word):WordResult {
		final sum = this + rhs.toUnsigned();
		return {value: sum, overflow: sum > 0xFFFF};
	}

	/** `SUBL` の減算。OF は、結果が 0〜65535 を外れたとき 1。 **/
	public function subLogical(rhs:Word):WordResult {
		final diff = this - rhs.toUnsigned();
		return {value: diff, overflow: diff < 0};
	}

	/**
		シフト命令（spec.md 6.4 節）。1 ビットシフトを `count` 回繰り返したものと同じ結果になる。
		OF は最後に押し出されたビット。`count` が 0 なら値はそのままで、OF は 0。
		`count` が 17 以上なら、17 と同じ結果と OF になる（`SLL`・`SRL` の OF は 16 と 17 以上で違うため、17 で打ち切る）。
	**/
	public function sla(count:Word):WordResult {
		final n = clampShiftCount(count);
		if (n == 0) {
			return {value: this, overflow: false};
		}
		final value:Int = (this & 0x8000) | ((this << n) & 0x7FFF);
		return {value: value, overflow: n <= 15 && bit(15 - n)};
	}

	/** `SRA`。規則は `sla` と同じ。 **/
	public function sra(count:Word):WordResult {
		final n = clampShiftCount(count);
		if (n == 0) {
			return {value: this, overflow: false};
		}
		// 15 ビット以上ずらすと、すべてのビットが符号と同じになる。
		// 式の中の演算は Int で行う（Word が期待される位置だと、Word の演算子が選ばれて再帰になるため）
		final value:Int = toSigned() >> (n > 15 ? 15 : n);
		return {value: value, overflow: bit(n > 16 ? 15 : n - 1)};
	}

	/** `SLL`。規則は `sla` と同じ。 **/
	public function sll(count:Word):WordResult {
		final n = clampShiftCount(count);
		if (n == 0) {
			return {value: this, overflow: false};
		}
		final value:Int = n >= 16 ? 0 : this << n;
		return {value: value, overflow: n <= 16 && bit(16 - n)};
	}

	/** `SRL`。規則は `sla` と同じ。 **/
	public function srl(count:Word):WordResult {
		final n = clampShiftCount(count);
		if (n == 0) {
			return {value: this, overflow: false};
		}
		final value:Int = n >= 16 ? 0 : this >> n;
		return {value: value, overflow: n <= 16 && bit(n - 1)};
	}

	static inline function clampShiftCount(count:Word):Int {
		final n = count.toUnsigned();
		return n > 17 ? 17 : n;
	}
}

/** 演算の結果と OF の組。 **/
@:structInit
class WordResult {
	public final value:Word;
	public final overflow:Bool;
}
