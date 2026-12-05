package casl2x;

/**
	アセンブルしたプログラム 1 つ（START〜END）。番地はプログラムの先頭からの相対番地（docs/design/casl2x.md 2.3 節）。
	アセンブルが作り、リンクが読む。
**/
typedef ProgramObject = {
	/** 入口名（`START` のラベル）。ラベルのない `START`（エラーは報告済み）は null で、公開名の表に入れない。 **/
	final name:Null<String>;

	/** エラーの報告と区切りの行用。 **/
	final file:String;

	/** `START` の行（区切りの行と、リンクのエラーの行）。 **/
	final startLine:Int;

	/** 実行開始番地（相対）。 **/
	final entry:Int;

	/** 占めた番地の一番後ろ + 1（CASL II/X 仕様 1.5 節）。 **/
	final size:Int;

	/** 置いたワード。相対番地の順とは限らない（`ORG`）。 **/
	final words:Array<PlacedWord>;

	/** ワードに付かない 1 行のコメント。 **/
	final notes:Array<Note>;

	/** 補正するワード（プログラムの先頭の番地を足す）の相対番地。 **/
	final relocations:Array<Int>;

	/** 連係するワード（ほかのプログラムの公開名の番地に置き換える）。 **/
	final externals:Array<External>;

	/** `GLOBAL` で公開したラベル（CASL II/X 仕様 1.8 節）。入口名は入れない。`GLOBAL` に書いた順。 **/
	final globals:Array<GlobalAt>;

	/** ラベルの表。入口名も、実行開始番地で入れる。 **/
	final labels:Array<LabelAt>;
}

typedef PlacedWord = {
	/** 相対番地。 **/
	final at:Int;

	/** 0〜0xFFFF。補正するワードと連係するワードは、リンクで書き換える。 **/
	var value:Int;

	/** このワードを生んだ行。 **/
	final line:Int;

	/** `// 番地: ` の後ろに書くもの。付けないワードは null。 **/
	final comment:Null<String>;

	/** 行の表（docs/design/casl2x.md 4.3 節）に入れるか。命令の第 1 ワードと、`DC` の各定数の最初のワード。 **/
	final listed:Bool;
}

typedef Note = {
	/** 相対番地。コメントの番地と、置く場所に使う。 **/
	final at:Int;

	/** 元の行。 **/
	final text:String;

	/** `// 番地: ` を付けるか。マクロの元の行は付けない。 **/
	final withAddress:Bool;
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
