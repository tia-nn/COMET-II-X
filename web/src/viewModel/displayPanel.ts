// ディスプレイのパネルに出す行（docs/design/detail/frontend.md 2.4 節、basic/frontend.md 2.7 節）。React に依存しない。
// 描くたびに、ディスプレイの領域を peekMemory で読む（2,000 ワード）。

import type { SimView } from "#/sim/types";
import { displayLines } from "#/viewModel/display";

export type DisplayPanelViewModel = {
  lines: string[];
};

export function displayPanelViewModel(view: SimView): DisplayPanelViewModel {
  return { lines: displayLines((address) => view.peekMemory(address)) };
}
