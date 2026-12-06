// シミュレータと画面の間の約束（型だけ。docs/design/detail/frontend.md 2.1 節）。React に依存しない。
// 画面（components/、hooks/）と story の作り物は、SimController ではなくここから型を import する。

/** 停止の理由。0 が停止していない、1 が電源オフ、2 が IF が 0 のままの HLT（HALT DEADLOCK）。 */
export type HaltReason = 0 | 1 | 2;

/**
 * 画面が読むコアの状態。コアの API（Machine の getter）の形を画面との約束にしないため、素の readonly の値にする。
 * メモリは大きいので入れず、SimView の peekMemory で読む。レジスタの値は 0〜0xFFFF。
 */
export type MachineState = {
  readonly haltReason: HaltReason;
  /** HLT で割り込みを待っているか。IF が 0 のままの HLT で停止したときも true のまま。 */
  readonly waiting: boolean;
  /** 装置が出している割り込みの要求。ビット n がベクタ n（8〜15）。 */
  readonly irqRequests: number;
  /** 電源オフのときの終了コード（0〜255）。 */
  readonly exitCode: number;
  /** リセットから完了した命令の数（トレースの通し番号と同じ）。 */
  readonly instructionCount: number;
  readonly pr: number;
  /** GR0〜7。 */
  readonly gr: readonly number[];
  readonly sp: number;
  /** bit4 = PL、bit3 = IF、bit2 = OF、bit1 = SF、bit0 = ZF。 */
  readonly fr: number;
  readonly vtb: number;
  readonly ksp: number;
  readonly dsp: number;
};

/** 最新のステップを実行する前のレジスタの値。比べて強調するレジスタだけ（PR は命令ごとに変わるので入れない）。 */
export type RegisterSnapshot = Pick<MachineState, "gr" | "sp" | "fr" | "vtb" | "ksp" | "dsp">;

/** 制御の状態。コアの停止（電源オフ、デッドロック）とは別に持つ。 */
export type ControlState = "paused" | "running" | "breakpoint";

/** 速さ。命令/秒か、最大。 */
export type Speed = 1 | 5 | 10 | "max";

/** 開けなかったファイル（形式の誤り）。 */
export type LoadError = {
  fileName: string;
  /** 1 から数えた誤りの行。 */
  line: number;
  message: string;
};

/** 画面が読むトレースの行。0 がいちばん古い行。 */
export interface TraceView {
  /** 持っている行の数。 */
  readonly length: number;
  /** i 番目（0 がいちばん古い）の行。範囲の外なら undefined。 */
  at(i: number): string | undefined;
}

/** 実行中（ステップを含む）に起きた想定外の例外を受け取る関数。 */
export type RunErrorListener = (error: unknown) => void;

/** 画面が読むもの。版の番号が変わったら読み直す。 */
export interface SimView {
  /** 状態が変わったら listener を呼ぶ。戻り値で購読を外す。 */
  subscribe(listener: () => void): () => void;
  /** 状態が変わるたびに 1 増える版の番号。 */
  getVersion(): number;
  /** コアの状態。同じ版の間は同じ値を返す。 */
  getMachine(): MachineState;
  /** メモリを読む。番地は下位 16 ビットだけを使う。副作用は起こさない。 */
  peekMemory(address: number): number;
  getControlState(): ControlState;
  getSpeed(): Speed;
  /** 開いているファイルの名前。まだ開いていなければ undefined。 */
  getFileName(): string | undefined;
  /** 開いているイメージの文字列。まだ開いていなければ undefined。 */
  getImageText(): string | undefined;
  /** 直前に開けなかったファイル。次に開けたら消える。 */
  getLoadError(): LoadError | undefined;
  /** ブレークポイントの番地。 */
  getBreakpoints(): ReadonlySet<number>;
  getTrace(): TraceView;
  /**
   * 最新のステップ（命令の行かトラップの行）を実行する直前のレジスタの値。停止の行は飛ばす。
   * SVC は命令の行とトラップの行で 1 つのステップとし、命令を実行する前の値を返す。
   * CPU のリセットの後、ステップをまだ 2 つ受けていなければ undefined。
   */
  getRegistersBeforeLatest(): RegisterSnapshot | undefined;
  /**
   * 実行中（ステップを含む）に想定外の例外が起きたら listener を呼ぶ。起きるたびに 1 回だけ呼び、状態としては残さない。
   * 呼ぶ前にループを止めて一時停止中にしている。戻り値で購読を外す。
   */
  onRunError(listener: RunErrorListener): () => void;
}

/** 画面からの操作。 */
export interface SimActions {
  /** イメージを開く。形式の誤りなら、ほかの状態を変えずに getLoadError() に残す。 */
  open(fileName: string, text: string): void;
  /** メモリの読み直しの後に CPU のリセットを行う。 */
  reset(): void;
  /** 1 ステップ進める。ブレークポイントは見ない。状態は一時停止中にする。 */
  step(): void;
  run(): void;
  pause(): void;
  setSpeed(speed: Speed): void;
  /** 番地のブレークポイントを置くか外す。 */
  toggleBreakpoint(address: number): void;
}
