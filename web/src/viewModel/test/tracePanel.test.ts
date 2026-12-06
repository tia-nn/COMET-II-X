// トレースのパネルに出す行（docs/design/detail/frontend.md 3.7 節、web/src/viewModel/tracePanel.ts のドキュメントコメント）。
// 描くのはリングバッファの最新の 200 行だけ。表の行の決まりは traceRows.test.ts で確かめる。

import { describe, expect, it } from "vitest";
import { fakeView } from "#/stories/fakeSim";
import { tracePanelViewModel, VISIBLE_LINES } from "#/viewModel/tracePanel";

const GR = "0000,0000,0000,0000,0000,0000,0000,0000";
const inst = (n: number) => `#${n} PR=0010 IW=1400 GR=${GR} SP=E000 FR=00 MW=-`;

describe("tracePanelViewModel", () => {
  it("トレースが空なら empty で、行はない", () => {
    expect(tracePanelViewModel(fakeView())).toEqual({ empty: true, rows: [] });
  });

  it("200 行以下なら、すべての行を出す", () => {
    const vm = tracePanelViewModel(fakeView({ trace: [inst(1), inst(2), inst(3)] }));
    expect(vm.empty).toBe(false);
    expect(vm.rows).toHaveLength(3);
  });

  it("200 行を超えたら、最新の 200 行だけを出す", () => {
    const trace = Array.from({ length: 250 }, (_, i) => inst(i + 1));
    const vm = tracePanelViewModel(fakeView({ trace }));
    expect(VISIBLE_LINES).toBe(200);
    expect(vm.rows).toHaveLength(200);
    expect(vm.rows[0]).toMatchObject({ kind: "inst", n: 51 });
    expect(vm.rows[199]).toMatchObject({ kind: "inst", n: 250 });
  });
});
