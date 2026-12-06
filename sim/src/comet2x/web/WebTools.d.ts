// comet2x.web.WebTools（WebTools.hx）の手書きの型定義。docs/design/basic/simulator.md 2 章、3 章。
// 公開する API を変えたら、ここも直す。

/** `$readmemh` の形式の誤り（`Machine.loadImage` と `WebTools.imageLineAddresses` が投げる）。 */
export interface ImageFormatError extends Error {
	/** 1 から数えた行番号。 */
	readonly line: number;
}

/** フロントエンドの表示に要るものをまとめた、状態を持たない関数。 */
export declare class WebTools {
	private constructor();

	/** 第 1 ワードから命令の長さを返す。1 か 2、不正命令なら 0。 */
	static instructionLength(first: number): 0 | 1 | 2;

	/**
	 * 1 命令を文字列にする（`LAD GR1,#0041`、`ADDA GR1,GR2`、`LD GR1,#0060,GR2`）。
	 * 1 ワード長なら `second` は使わない。不正命令は `DC #F000` のように書く。
	 */
	static disassemble(first: number, second: number): string;

	/**
	 * `$readmemh` の行ごとの番地。ワードの行はその番地、`@` の行、コメントの行、空の行は -1。
	 * @throws ImageFormatError 形式の誤り
	 */
	static imageLineAddresses(text: string): number[];
}
