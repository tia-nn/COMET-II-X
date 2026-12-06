package casl2x.syntax;

/** 文字定数の文字の符号（CASL II/X 仕様 1.3 節）。符号への対応は、この関数だけに閉じ込める（docs/design/detail/casl2x.md 2.1 節）。 **/
class CharCode {
	/**
		段階 4a では、間隔と ASCII の図形文字（`0x20`〜`0x7E`）をそのまま返す。
		JIS X 0201 のほかの文字を書けるようにするときは、ここだけを直す。
		@param codePoint Unicode の符号位置
		@return 1 ワードの下位 8 ビットに置く符号。書けない文字なら null
	**/
	public static function encode(codePoint:Int):Null<Int> {
		return codePoint >= 0x20 && codePoint <= 0x7E ? codePoint : null;
	}
}
