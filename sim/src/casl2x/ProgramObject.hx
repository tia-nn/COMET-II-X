package casl2x;

/**
	アセンブルしたプログラム 1 つ（START〜END）。番地はプログラムの先頭からの相対番地（docs/design/detail/casl2x.md 2.3 節）。
	アセンブルが作り、リンクが読む。
**/
typedef ProgramObject = {
	/** 入口名（`START` のラベル）。ラベルのない `START`（エラーは報告済み）は null で、公開名の表に入れない。 **/
	final name:Null<String>;

	/** エラーの報告と区切りの行用。 **/
	final file:String;

	/** 実行開始番地（相対）。 **/
	final entry:Int;

	/** 占めた番地の一番後ろ + 1（CASL II/X 仕様 1.5 節）。 **/
	final size:Int;

	/** 置いたワード。置いた順で、相対番地の順とは限らない（`ORG`）。 **/
	final words:Array<PlacedWord>;

	/** `DS` で確保した領域。`DS 0` も入れる。番地の順。 **/
	final spaces:Array<Space>;

	/**
		文の記録（CASL II/X 仕様 3.3 節）。処理した順で、並びに意味がある（CASL II/X 仕様 3.4 節）。
		先頭は必ず `Start` で、その `line` が `START` の行（区切りの行と、リンクのエラーの行）。
	**/
	final statements:Array<StatementAt>;

	/** 補正するワード（プログラムの先頭の番地を足す）の相対番地。番地の順。 **/
	final relocations:Array<Int>;

	/** 連係するワード（ほかのプログラムの公開名の番地に置き換える）。番地の順（同じ番地なら現れた順）。 **/
	final externals:Array<External>;

	/** `GLOBAL` で公開したラベル（CASL II/X 仕様 1.8 節）。入口名は入れない。`GLOBAL` に書いた順。 **/
	final globals:Array<GlobalAt>;

	/** プログラムの中の全ラベル。入口名も、実行開始番地で入れる。番地の順（同じ番地なら定義した順。入口名が先）。 **/
	final labels:Array<LabelAt>;
}

typedef PlacedWord = {
	/** 相対番地。 **/
	final at:Int;

	/** 0〜0xFFFF。補正するワードと連係するワードは、リンクで書き換える前の値。 **/
	var value:Int;
}

typedef Space = {
	/** 先頭の相対番地。 **/
	final at:Int;

	/** ワード数。`DS 0` なら 0。 **/
	final size:Int;
}

/** 文の記録 1 つ（CASL II/X 仕様 3.3 節）。 **/
typedef StatementAt = {
	final kind:StatementKind;

	/** ソースの行。`Expansion` と `Literal` は、マクロ命令とリテラルを書いた行。 **/
	final line:Int;

	/** 相対番地。種類ごとの意味は CASL II/X 仕様 3.3 節。 **/
	final at:Int;

	/** 元の行そのまま。`Expansion` は展開した命令（`PUSH 0,GR1`）、`Literal` はソースに書いた定数（`=#0001`）。 **/
	final text:String;
}

enum StatementKind {
	Start;
	Ds;
	Org;
	Instruction;

	/** @param constants 各定数の最初のワードの相対番地 **/
	Dc(constants:Array<Int>);

	Macro;

	/** @param macroName マクロ名（`macro` は Haxe の予約語なので、CXO の欄名と変える） **/
	Expansion(macroName:String);

	Literal;
}

typedef External = {
	/** 連係するワードの相対番地。 **/
	final at:Int;

	final name:String;

	/** そのラベルを参照した行と、オペランドの列（エラー用）。 **/
	final line:Int;

	final column:Int;
}

typedef LabelAt = {
	final name:String;

	/** 相対番地。 **/
	final at:Int;

	/** 定義した行。入口名は `START` の行。 **/
	final line:Int;
}

typedef GlobalAt = {
	final name:String;

	/** 相対番地。 **/
	final at:Int;

	/** `GLOBAL` のオペランドにその名前を最初に書いた行と列（公開名の重なりのエラー用）。 **/
	final line:Int;

	final column:Int;
}
