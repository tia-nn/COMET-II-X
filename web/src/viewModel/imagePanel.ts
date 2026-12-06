// イメージのパネルに出す行と強調（docs/design/detail/frontend.md 2.4 節、3.5 節、basic/frontend.md 2.5 節）。React に依存しない。
// 2 段に分ける:
// - imageIndex: 開いたイメージの文字列から、行、行の番地、番地を書く最後の行、行の値を作る。文字列が変わったときだけ作り直す（使う側の useMemo）。
// - imagePanelViewModel: 描くたびに、行ごとの PR の強調、ブレークポイント、今の値、上書きを決める。
//   - 行の番地は WebTools.imageLineAddresses で決める。同じ番地の行が複数あれば、ブレークポイントの印と PR の強調はそのすべてに出る。
//   - その番地を書く最後の行の値が今のメモリと違えば、行に今の値を添える。後の行に上書きされた行は薄くし、今の値は添えない。
//   - ファイルの欄は、読み込めなかったファイルがあればその名前を赤で、なければ開いているファイルの名前を出す。

import type { ImageLineProps } from "#/components/image/ImageLine";
import type { SimView } from "#/sim/types";
import { inRange } from "#/viewModel/address";
import { imageLineAddresses, imageLines, imageWordValue, lastLineOfAddress } from "#/viewModel/image";
import { instructionWords } from "#/viewModel/instruction";

export type ImageIndex = {
  lines: readonly string[];
  /** 行のワードの番地。ワードの行でなければ -1。 */
  addresses: readonly number[];
  /** 番地から、その番地を書く最後の行の番号。 */
  lastLine: ReadonlyMap<number, number>;
  /** 行のワードの値。ワードの行でなければ undefined。 */
  values: readonly (number | undefined)[];
};

/** 開いたイメージの文字列から行と番地を作る。開いていなければ（undefined）空。 */
export function imageIndex(text: string | undefined): ImageIndex {
  if (text === undefined) {
    return { lines: [], addresses: [], lastLine: new Map(), values: [] };
  }
  const lines = imageLines(text);
  const addresses = imageLineAddresses(text);
  return { lines, addresses, lastLine: lastLineOfAddress(addresses), values: lines.map(imageWordValue) };
}

/** ImageLine に渡す 1 行（押したときの関数は除く）。 */
export type ImageLineViewModel = Omit<ImageLineProps, "onToggleBreakpoint">;

export type ImagePanelViewModel = {
  /** ファイルの欄に出す名前。 */
  fileName: string | undefined;
  /** ファイルの欄を赤にするか（読み込めなかったとき）。 */
  invalid: boolean;
  /** イメージを開いているか。 */
  opened: boolean;
  lines: ImageLineViewModel[];
  /** PR の 1 ワード目の行（最初のもの）の番号。なければ -1。 */
  prLine: number;
};

export function imagePanelViewModel(view: SimView, index: ImageIndex): ImagePanelViewModel {
  const pr = view.getMachine().pr;
  const prLength = instructionWords(view.peekMemory(pr));
  const breakpoints = view.getBreakpoints();
  const loadError = view.getLoadError();
  const lines = index.lines.map((text, i): ImageLineViewModel => {
    const address = index.addresses[i] ?? -1;
    const hasAddress = address >= 0;
    const overwritten = hasAddress && index.lastLine.get(address) !== i;
    const memory = hasAddress && !overwritten ? view.peekMemory(address) : undefined;
    return {
      no: i + 1,
      text,
      address,
      pr: hasAddress && inRange(address, pr, prLength),
      prFirst: address === pr,
      breakpoint: hasAddress && breakpoints.has(address),
      current: memory !== undefined && memory !== index.values[i] ? memory : undefined,
      overwritten,
    };
  });
  return {
    fileName: loadError?.fileName ?? view.getFileName(),
    invalid: loadError !== undefined,
    opened: view.getImageText() !== undefined,
    lines,
    prLine: index.addresses.indexOf(pr),
  };
}
