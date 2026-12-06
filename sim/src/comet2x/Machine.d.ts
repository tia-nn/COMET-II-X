// comet2x.Machine（Machine.hx）の手書きの型定義。docs/design/basic/simulator.md 1 章、3 章。
// 公開する API を変えたら、ここも直す。
// loadImage が投げる ImageFormatError の型は web/WebTools.d.ts に書く（ビルドで 1 つのファイルにつなぐ）。

/** 外側の層に見せるコアの API。受け渡しはプレーンな値（数値、文字列）に限る。 */
export declare class Machine {
	/** 電源とタイマーをつないだマシンを、リセット時の状態で作る。 */
	constructor();

	/** リセット時の状態にする。レジスタ、割り込みシャドウ、待っている状態、電源、タイマー、停止の状態、命令の数を戻す。メモリは消さない。 */
	reset(): void;

	/**
	 * `$readmemh` 形式の文字列をメモリに読み込む。RAM とディスプレイの領域を 0 にしてから書く。レジスタは変えない。
	 * @throws ImageFormatError 形式の誤り。そのときメモリは変えない
	 */
	loadImage(text: string): void;

	/**
	 * 1 ステップ進める。1 ステップは、命令を 1 つ実行する（`SVC` や、受け付けた割り込みなら、その後のトラップへの進入まで含める）か、
	 * フォールト（不正命令、特権違反）でトラップへ 1 回進入するか、`HLT` で待っている間の 1 回分か。進めたら true。停止していたら何もせず false。
	 */
	step(): boolean;

	/** 停止するか、`maxSteps` ステップ進めるまで動かす。進めたステップの数を返す。 */
	run(maxSteps: number): number;

	/** 停止しているか。`HLT` で割り込みを待っているだけなら停止ではない。 */
	isHalted(): boolean;

	/** 停止の理由。0 が停止していない、1 が電源オフ、2 が IF が 0 のままの `HLT`（`HALT DEADLOCK`）。 */
	getHaltReason(): 0 | 1 | 2;

	/** `HLT` で割り込みを待っているか。IF が 0 のままの `HLT` で停止したときも true のまま。 */
	isWaiting(): boolean;

	/** 装置が出している割り込みの要求。ビット n がベクタ n（8〜15）。電源オフの後も、装置が保っている要求をそのまま返す。 */
	getIrqRequests(): number;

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

	/** FR（bit4〜0。bit4 = PL、bit3 = IF、bit2 = OF、bit1 = SF、bit0 = ZF）。 */
	getFR(): number;

	/** `VTB`（0〜0xFFF0。下位 4 ビットは常に 0）。 */
	getVTB(): number;

	/** `KSP`（0〜0xFFFF）。 */
	getKSP(): number;

	/** `DSP`（0〜0xFFFF）。 */
	getDSP(): number;

	/** メモリを読む。`addr` は下位 16 ビットだけを使う。装置レジスタも命令が読むのと同じ値を返す。副作用は起こさない。 */
	peekMemory(addr: number): number;

	/** リセットから完了した命令の数（トレースの通し番号と同じ）。フォールトした命令は数えない。 */
	getInstructionCount(): number;

	/**
	 * トレースの行を `f` に渡す。命令が完了したら命令の行、トラップへ進入したら `TRAP` の行（`SVC` は命令の行の後）。
	 * 電源オフで止まったときは、最後に `HALT POWEROFF` を渡す。IF が 0 のままの `HLT` で止まったときは、`HLT` の命令の行の後に `HALT DEADLOCK` を渡す。
	 * `HLT` で待っている間のステップでは、割り込みを受け付けるまで行を渡さない。
	 * `null` で外す。途中で設定・差し替えしてよい。
	 */
	setTraceListener(f: ((line: string) => void) | null): void;
}
