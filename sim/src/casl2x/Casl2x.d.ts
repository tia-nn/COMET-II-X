// casl2x.Casl2x（Casl2x.hx）の手書きの型定義。docs/design/basic/casl2x.md、docs/design/basic/simulator.md 3 章。
// 公開する API を変えたら、ここも直す。

/** ソースファイル 1 つ。 */
export interface Casl2xSource {
	/** ファイルの名前。エラーの報告とイメージのコメントにだけ使う。 */
	name: string;
	text: string;
}

/** CXO（オブジェクトファイル）1 つ。 */
export interface Casl2xObjectFile {
	/** CXO のファイルの名前（例: `main.cxo.json`）。CXO として読めないときのエラーの `file` にだけ使う。ほかのファイル名は、CXO の中の `source` を使う。 */
	name: string;
	/** CXO の JSON。 */
	text: string;
}

/** ラベルの表の 1 行。 */
export interface Casl2xLabel {
	/** そのラベルを定義したプログラムの入口名。 */
	program: string;
	name: string;
	/** 入口名は実行開始番地。 */
	address: number;
	/** 定義したファイル。 */
	file: string;
	/** 定義した行。1 から数える。入口名は START の行。 */
	line: number;
	/** 入口名は "entry"、GLOBAL で公開したラベルは "global"、ほかは "local"。 */
	kind: "entry" | "global" | "local";
}

/** プログラムの表の 1 行。イメージの先頭のコメントの表と同じ中身。 */
export interface Casl2xProgram {
	/** 入口名。 */
	name: string;
	/** 定義したファイル。 */
	file: string;
	/** START の行。1 から数える。 */
	line: number;
	/** 先頭の番地。 */
	base: number;
	/** 大きさ（ワード数。DS の領域も含む）。 */
	size: number;
	/** 実行開始番地。 */
	entry: number;
}

/** 行の表の 1 行。命令の第 1 ワードと、DC の各定数の最初のワード。 */
export interface Casl2xLine {
	address: number;
	file: string;
	/** 1 から数えた行番号。 */
	line: number;
}

/** アセンブルとリンクのエラー。 */
export interface Casl2xError {
	file: string;
	/** 1 から数えた行番号。ファイルに結び付かないエラーは 0。 */
	line: number;
	/** 問題のある項の先頭の列。1 から、Unicode の符号位置で数える（タブも 1 文字）。分からなければ 0。 */
	column: number;
	/** 日本語の文。 */
	message: string;
	/** アセンブルのエラーは "assemble"、リンクのエラー（CXO として読めないエラーも）は "link"。 */
	stage: "assemble" | "link";
}

export interface Casl2xResult {
	/** `$readmemh` の形式のイメージ。エラーがあれば null。 */
	image: string | null;
	/** リンクで並べた順。エラーがあれば空。 */
	programs: Casl2xProgram[];
	/** 番地の順。エラーがあれば空。 */
	labels: Casl2xLabel[];
	/** 番地の順。エラーがあれば空。 */
	lines: Casl2xLine[];
	/** ファイルの順、行、列の順。 */
	errors: Casl2xError[];
}

export interface Casl2xAssembleResult {
	/** CXO（オブジェクトファイル）の JSON。エラーがあれば null。 */
	object: string | null;
	/** 行、列の順。 */
	errors: Casl2xError[];
}

/** CASL II/X のアセンブラとリンカ。状態を持たない関数。 */
export declare class Casl2x {
	private constructor();

	/** ソースを渡された順にアセンブルし、プログラムを並べて連係して、イメージにする。 */
	static build(sources: Casl2xSource[]): Casl2xResult;

	/**
	 * ソースファイル 1 つをアセンブルして、CXO（オブジェクトファイル）の JSON にする。
	 * 連係とプログラムの番地の決定はしない。
	 */
	static assemble(source: Casl2xSource): Casl2xAssembleResult;

	/** CXO を渡された順に並べて連係し、イメージにする。結果の形は `build` と同じ。 */
	static link(objects: Casl2xObjectFile[]): Casl2xResult;
}
