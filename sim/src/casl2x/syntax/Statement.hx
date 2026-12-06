package casl2x.syntax;

/**
	ソースの 1 行を、ラベル、命令コード、オペランドに切ったもの（docs/design/detail/casl2x.md 2.1 節）。
	空行と注釈行は `Statement` にしない。列はどれも 1 から、Unicode の符号位置で数える。
**/
typedef Statement = {
	/** 1 から数えた行番号。 **/
	final line:Int;

	/** 元の行そのまま（行末の `\r` だけ落とす）。文の記録に入れ、タブの置き換えと行末の空白の除去はイメージの出力で行う（CASL II/X 仕様 3.3 節）。 **/
	final source:String;

	final label:Null<String>;
	final labelColumn:Int;

	/** 命令コード。命令コードを書いていない行（ラベルだけの行。エラーは報告済み）は空文字列。 **/
	final op:String;

	final opColumn:Int;
	final operands:Array<OperandAt>;
}

/** オペランドの項 1 つと、その先頭の列。 **/
typedef OperandAt = {
	final operand:Operand;
	final column:Int;

	/** 項の書き方そのまま（マクロを展開した命令の文字列に使う。CASL II/X 仕様 3.3 節）。 **/
	final text:String;
}

/** オペランドの項。この段では、命令ごとのオペランドの形を見ない。 **/
enum Operand {
	/** `GR0`〜`GR7` **/
	Gr(n:Int);

	/** 10 進定数。下位 16 ビットと、−65537〜65537 に切り詰めた値（CASL II/X 仕様 1.3 節、1.5 節。`DS` の 65537 以上を相対番地の上限で捕まえるため 65537 まで持つ）。 **/
	Dec(low:Int, clamped:Int);

	/** 16 進定数（`#` の後に 4 桁）。 **/
	Hex(value:Int);

	/** 文字定数の中身（`''` を `'` に戻したもの）。符号にはしない（`CharCode`）。 **/
	Str(text:String);

	/** `=` の後ろ（`Dec`、`Hex`、`Str` のどれか）。`text` は `=` を含む書き方（コメント用）。 **/
	Literal(inner:Operand, text:String);

	/** 仮引数（`&` の後の名前。`&` は含まない）。マクロの本体の中でだけ書ける（CASL II/X 仕様 1.7 節）。 **/
	Param(name:String);

	/** ラベル。制御レジスタの名前もここに入る（アセンブルで読み替える）。 **/
	Label(name:String);

	/** 書き方の誤った項。エラーは報告済み。項の数を保って、命令の長さを決められるようにするために置く。 **/
	Invalid;
}
