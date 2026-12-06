// ヘッダーの実行の操作と状態表示（docs/design/detail/frontend.md 3.3 節、basic/frontend.md 2.1 節、web/src/viewModel/runControls.ts のドキュメントコメント）。
// 状態表示は、コアの停止、割り込み待ち、制御の状態の順に見る。
// ステップはコアが停止したら押せない。実行はコアが停止したときと実行中は押せない。一時停止は実行中だけ押せる。

import { describe, expect, it } from "vitest";
import { fakeView } from "#/stories/fakeSim";
import { runControlsViewModel } from "#/viewModel/runControls";

describe("runControlsViewModel", () => {
  it("一時停止中は、ステップと実行を押せ、一時停止は押せない", () => {
    const vm = runControlsViewModel(fakeView({ controlState: "paused" }));
    expect(vm).toMatchObject({ stepDisabled: false, runDisabled: false, pauseDisabled: true, status: { kind: "paused" } });
  });

  it("実行中は、実行を押せず、一時停止を押せる", () => {
    const vm = runControlsViewModel(fakeView({ controlState: "running" }));
    expect(vm).toMatchObject({ stepDisabled: false, runDisabled: true, pauseDisabled: false, status: { kind: "running" } });
  });

  it("ブレークポイントで止まっているときは、一時停止中と同じく押せる", () => {
    const vm = runControlsViewModel(fakeView({ controlState: "breakpoint" }));
    expect(vm).toMatchObject({ stepDisabled: false, runDisabled: false, pauseDisabled: true, status: { kind: "breakpoint" } });
  });

  it("電源オフで停止したら、終了コードを出し、ステップも実行も押せない", () => {
    const vm = runControlsViewModel(fakeView({ haltReason: 1, exitCode: 3 }));
    expect(vm).toMatchObject({ stepDisabled: true, runDisabled: true, pauseDisabled: true, status: { kind: "powerOff", exitCode: 3 } });
  });

  it("デッドロックで停止したら、デッドロックを出す", () => {
    const vm = runControlsViewModel(fakeView({ haltReason: 2 }));
    expect(vm).toMatchObject({ stepDisabled: true, runDisabled: true, status: { kind: "deadlock" } });
  });

  it("割り込みを待っている間は、制御の状態より先に割り込み待ちを出す", () => {
    expect(runControlsViewModel(fakeView({ waiting: true, controlState: "running" })).status).toEqual({ kind: "waiting" });
    expect(runControlsViewModel(fakeView({ waiting: true, controlState: "paused" })).status).toEqual({ kind: "waiting" });
  });

  it("コアの停止は、割り込み待ちより先に見る", () => {
    expect(runControlsViewModel(fakeView({ waiting: true, haltReason: 2 })).status).toEqual({ kind: "deadlock" });
  });

  it("速さと実行した命令の数をそのまま出す", () => {
    const vm = runControlsViewModel(fakeView({ speed: "max", instructionCount: 1234 }));
    expect(vm.speed).toBe("max");
    expect(vm.instructionCount).toBe(1234);
  });
});
