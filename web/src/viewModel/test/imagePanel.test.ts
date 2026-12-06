// イメージのパネルの行と強調（docs/design/detail/frontend.md 3.5 節、basic/frontend.md 2.5 節、web/src/viewModel/imagePanel.ts のドキュメントコメント）。

import { describe, expect, it } from "vitest";
import { fakeView } from "#/stories/fakeSim";
import { imageIndex, imagePanelViewModel } from "#/viewModel/imagePanel";

// 0010: LAD（2 ワード）、0012: NOP。@0012 で戻って 0012 を書き直す
const IMAGE = ["// test", "@0010", "1210", "0005", "0000", "@0012", "1400", ""].join("\n");

describe("imageIndex", () => {
  it("開いていなければ空", () => {
    const index = imageIndex(undefined);
    expect(index.lines).toEqual([]);
    expect(index.addresses).toEqual([]);
    expect(index.values).toEqual([]);
    expect(index.lastLine.size).toBe(0);
  });

  it("行、行の番地、行の値、番地を書く最後の行を作る", () => {
    const index = imageIndex(IMAGE);
    expect(index.lines).toEqual(["// test", "@0010", "1210", "0005", "0000", "@0012", "1400"]);
    // 最後の改行の後の空の行を addresses が数えるかは決まっていないので、lines の行の分だけを見る
    expect(index.addresses.slice(0, index.lines.length)).toEqual([-1, -1, 0x10, 0x11, 0x12, -1, 0x12]);
    expect(index.values).toEqual([undefined, undefined, 0x1210, 0x0005, 0x0000, undefined, 0x1400]);
    expect(index.lastLine.get(0x12)).toBe(6);
    expect(index.lastLine.get(0x10)).toBe(2);
  });
});

/** イメージを読み込んだメモリ（後の行が残る）。 */
const loaded = new Map([
  [0x10, 0x1210],
  [0x11, 0x0005],
  [0x12, 0x1400],
]);

describe("imagePanelViewModel", () => {
  it("行番号は 1 から、文字列と番地をそのまま渡す", () => {
    const vm = imagePanelViewModel(fakeView({ imageText: IMAGE, memory: loaded }), imageIndex(IMAGE));
    expect(vm.opened).toBe(true);
    expect(vm.lines.map((l) => l.no)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(vm.lines[2]).toMatchObject({ text: "1210", address: 0x10 });
    expect(vm.lines[0]?.address).toBe(-1);
  });

  it("PR の命令のワードの行（2 ワード命令なら 2 行）を強調し、1 ワード目の行に印を付ける", () => {
    const vm = imagePanelViewModel(fakeView({ imageText: IMAGE, memory: loaded, PR: 0x10 }), imageIndex(IMAGE));
    expect(vm.lines.map((l) => l.pr)).toEqual([false, false, true, true, false, false, false]);
    expect(vm.lines.map((l) => l.prFirst)).toEqual([false, false, true, false, false, false, false]);
    expect(vm.prLine).toBe(2);
  });

  it("同じ番地の行が複数あれば、PR の強調とブレークポイントはそのすべてに出る", () => {
    const vm = imagePanelViewModel(fakeView({ imageText: IMAGE, memory: loaded, PR: 0x12, breakpoints: [0x12] }), imageIndex(IMAGE));
    expect(vm.lines.map((l) => l.pr)).toEqual([false, false, false, false, true, false, true]);
    expect(vm.lines.map((l) => l.breakpoint)).toEqual([false, false, false, false, true, false, true]);
    // 最初のもの
    expect(vm.prLine).toBe(4);
  });

  it("PR の行がなければ prLine は -1", () => {
    const vm = imagePanelViewModel(fakeView({ imageText: IMAGE, memory: loaded, PR: 0x40 }), imageIndex(IMAGE));
    expect(vm.prLine).toBe(-1);
    expect(vm.lines.some((l) => l.pr)).toBe(false);
  });

  it("後の行に上書きされた行は薄くし、今の値は添えない", () => {
    const vm = imagePanelViewModel(fakeView({ imageText: IMAGE, memory: loaded }), imageIndex(IMAGE));
    expect(vm.lines[4]).toMatchObject({ overwritten: true, current: undefined });
    expect(vm.lines[6]).toMatchObject({ overwritten: false, current: undefined });
  });

  it("その番地を書く最後の行の値が今のメモリと違えば、今の値を添える", () => {
    const memory = new Map(loaded);
    memory.set(0x11, 0x0007);
    const vm = imagePanelViewModel(fakeView({ imageText: IMAGE, memory }), imageIndex(IMAGE));
    expect(vm.lines[3]?.current).toBe(0x0007);
    expect(vm.lines[2]?.current).toBeUndefined();
  });

  it("ファイルの欄は、読み込めなかったファイルがあればその名前を赤で出す", () => {
    const ok = imagePanelViewModel(fakeView({ fileName: "a.hex", imageText: IMAGE }), imageIndex(IMAGE));
    expect([ok.fileName, ok.invalid]).toEqual(["a.hex", false]);
    const ng = imagePanelViewModel(
      fakeView({ fileName: "a.hex", imageText: IMAGE, loadError: { fileName: "b.hex", line: 1, message: "x" } }),
      imageIndex(IMAGE),
    );
    expect([ng.fileName, ng.invalid]).toEqual(["b.hex", true]);
  });

  it("開いていなければ、行はなく opened は false", () => {
    const vm = imagePanelViewModel(fakeView(), imageIndex(undefined));
    expect(vm.opened).toBe(false);
    expect(vm.lines).toEqual([]);
    expect(vm.fileName).toBeUndefined();
  });
});
