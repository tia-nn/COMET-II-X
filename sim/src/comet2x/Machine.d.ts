// comet2x.Machine（Machine.hx）の手書きの型定義。docs/design/simulator.md 2 章、4.3 節。
// 公開する API を変えたら、ここも直す。
// loadImage が投げる ImageFormatError の型は web/WebTools.d.ts に書く（ビルドで 1 つのファイルにつなぐ）。

/** 外側の層に見せるコアの API。受け渡しはプレーンな値（数値、文字列）に限る。 */
export declare class Machine {
	/** 電源だけをつないだマシンを、リセット時の状態で作る。 */
	constructor();

	/** リセット時の状態にする。レジスタ、電源、停止の状態、命令の数を戻す。メモリは消さない。 */
	reset(): void;

	/**
	 * `$readmemh` 形式の文字列をメモリに読み込む。RAM とディスプレイの領域を 0 にしてから書く。レジスタは変えない。
	 * @throws ImageFormatError 形式の誤り。そのときメモリは変えない
	 */
	loadImage(text: string): void;

	/** 1 命令を実行する。実行したら true。停止していたら何もせず false。不正命令に当たったときも、停止して false。 */
	step(): boolean;

	/** 停止するか、`maxInstructions` 個の命令を実行するまで動かす。実行した命令の数を返す。 */
	run(maxInstructions: number): number;

	/** 停止しているか。 */
	isHalted(): boolean;

	/** 停止の理由。0 が停止していない、1 が電源オフ、2 が不正命令（段階 1 では `SVC` も含む）。 */
	getHaltReason(): 0 | 1 | 2;

	/** 電源オフのときの終了コード（0〜255）。 */
	getExitCode(): number;

	/** PR（0〜0xFFFF）。 */
	getPR(): number;

	/**
	 * GR`i`（0〜0xFFFF）。
	 * @throws `i` が 0〜7 でないとき
	 */
	getGR(i: number): number;

	/** SP（0〜0xFFFF）。 */
	getSP(): number;

	/** FR（bit4〜0）。 */
	getFR(): number;

	/** メモリを読む。`addr` は下位 16 ビットだけを使う。装置レジスタも命令が読むのと同じ値を返す。副作用は起こさない。 */
	peekMemory(addr: number): number;

	/** リセットから完了した命令の数（トレースの通し番号と同じ）。不正命令は数えない。 */
	getInstructionCount(): number;

	/**
	 * 命令が完了するたびに、トレースの 1 行を `f` に渡す。止まったときは最後に `HALT POWEROFF` か `HALT ILLEGAL` を渡す。
	 * `null` で外す。途中で設定・差し替えしてよい。
	 */
	setTraceListener(f: ((line: string) => void) | null): void;
}
