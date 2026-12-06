// ディスプレイのパネルに出す行（docs/design/basic/frontend.md 2.7 節、CPU 仕様 5.3 節）。
// E000 +（行 × 128）+ 桁 のワードの下位 8 ビットを文字にして、80 桁 × 25 行。図形文字でない符号は空白。

import { describe, expect, it } from "vitest";
import { fakeView } from "#/stories/fakeSim";
import { displayPanelViewModel } from "#/viewModel/displayPanel";

describe("displayPanelViewModel", () => {
  it("ディスプレイの領域を 25 行 80 桁の文字にする", () => {
    const memory = new Map([
      [0xe000, 0x0041],
      [0xe000 + 128 * 24 + 79, 0x005a],
    ]);
    const { lines } = displayPanelViewModel(fakeView({ memory }));
    expect(lines).toHaveLength(25);
    expect(lines.every((l) => l.length === 80)).toBe(true);
    expect(lines[0]?.[0]).toBe("A");
    expect(lines[24]?.[79]).toBe("Z");
    expect(lines[1]).toBe(" ".repeat(80));
  });
});
