// ファイルごとの編集の状態をプロジェクトに合わせる手順（docs/design/detail/frontend.md 4.2 節）。
// 消したファイルの状態は捨て、名前を変えたファイルの状態は新しいパスへ移す（仮置き）。
import { describe, expect, it } from "vitest";
import { reconcileStates } from "#/editor/editorStates";

/** 持っている状態（パス → 中身）と、プロジェクト（パス → 中身）で呼ぶ。 */
function reconcile(stored: Record<string, string>, project: Record<string, string>) {
  return reconcileStates(
    Object.keys(stored),
    Object.keys(project),
    (p) => stored[p] ?? "",
    (p) => project[p] ?? "",
  );
}

describe("持っているパスがすべてプロジェクトにあるとき", () => {
  it("何もしない。中身が変わっていても（作り直すかは呼ぶ側が決める）", () => {
    expect(reconcile({ "a.cas": "x" }, { "a.cas": "y", "b.cas": "z" })).toEqual({ moves: [], removed: [] });
  });
});

describe("消したファイル", () => {
  it("捨てる", () => {
    expect(reconcile({ "a.cas": "x", "b.cas": "y" }, { "a.cas": "x" })).toEqual({ moves: [], removed: ["b.cas"] });
  });

  it("同じ中身の新しいファイルが現れても、状態を持っていたファイルなら移さない", () => {
    expect(reconcile({ "a.cas": "x", "b.cas": "x" }, { "a.cas": "x" })).toEqual({ moves: [], removed: ["b.cas"] });
  });
});

describe("名前を変えたファイル", () => {
  it("中身が同じ新しいパスが 1 つだけなら、そこへ移す", () => {
    expect(reconcile({ "a.cas": "x", "b.cas": "y" }, { "a.cas": "x", "lib/b.cas": "y" })).toEqual({ moves: [["b.cas", "lib/b.cas"]], removed: [] });
  });

  it("フォルダの名前を変えて、中身の違う複数のファイルが動いたときは、それぞれ移す", () => {
    const result = reconcile({ "k/a.cas": "1", "k/b.cas": "2", "main.cas": "m" }, { "os/a.cas": "1", "os/b.cas": "2", "main.cas": "m" });
    expect(result.moves.sort()).toEqual([
      ["k/a.cas", "os/a.cas"],
      ["k/b.cas", "os/b.cas"],
    ]);
    expect(result.removed).toEqual([]);
  });

  it("中身の同じものが 2 組以上あれば、どれがどれか分からないので移さずに捨てる", () => {
    const result = reconcile({ "k/a.cas": "", "k/b.cas": "" }, { "os/a.cas": "", "os/b.cas": "" });
    expect(result.moves).toEqual([]);
    expect(result.removed.sort()).toEqual(["k/a.cas", "k/b.cas"]);
  });

  it("中身が同じ新しいパスがなければ捨てる", () => {
    expect(reconcile({ "a.cas": "x" }, { "b.cas": "y" })).toEqual({ moves: [], removed: ["a.cas"] });
  });
});
