// トレースのパネルに出す行（docs/design/detail/frontend.md 2.4 節、3.6 節、3.7 節）。React に依存しない。
// 描くのは、リングバッファの最新の 200 行だけ。解析も、その行だけを描画のときに行う（表の行の決まりは traceRows.ts）。

import type { SimView } from "#/sim/types";
import { type TraceRow, traceRows } from "#/viewModel/traceRows";

/** 描く行の数。 */
export const VISIBLE_LINES = 200;

export type TracePanelViewModel = {
  /** トレースが空か（案内の文を出す）。 */
  empty: boolean;
  rows: TraceRow[];
};

export function tracePanelViewModel(view: SimView): TracePanelViewModel {
  const trace = view.getTrace();
  return { empty: trace.length === 0, rows: traceRows(trace, Math.max(0, trace.length - VISIBLE_LINES)) };
}
