// ラベルの表の行（docs/design/basic/frontend.md 3.6 節）。React を知らない関数にして、Node.js でテストする。

import type { Casl2xLabel } from "#/core/index";
import { hexWord } from "#/viewModel/format";

/** 入口名の補足。 */
export const ENTRY_NOTE = "入口名。実行開始";

/** 表の 1 行。 */
export type LabelRow = {
  name: string;
  /** 番地（4 桁の 16 進）。 */
  address: string;
  /** 定義した行（1 から）。 */
  line: number;
  /** 補足。入口名だけ ENTRY_NOTE、ほかは ""。 */
  note: string;
};

/** ラベルの表（番地の順）を、そのままの並びで表の行にする。 */
export function labelRows(labels: readonly Casl2xLabel[]): LabelRow[] {
  return labels.map((l) => ({
    name: l.name,
    address: hexWord(l.address),
    line: l.line,
    note: l.name === l.program ? ENTRY_NOTE : "",
  }));
}
