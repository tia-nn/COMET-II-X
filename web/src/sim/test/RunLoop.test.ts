// RunLoop: requestAnimationFrame で 1 フレームごとに進める。速さは 1、5、10 命令/秒と最大。
// 速さを指定したときは「前のフレームからの経過時間 × 速さ」を持ち越しの値に足し、その整数の分だけ実行する。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type FrameBudget, RunLoop } from "#/sim/RunLoop";
import { type Frames, installFrames } from "#/sim/test/frames";
import type { Speed } from "#/sim/types";

let frames: Frames;

beforeEach(() => {
  frames = installFrames();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 渡された量を記録し、いつも続ける runner。 */
function recorder() {
  const budgets: FrameBudget[] = [];
  const runner = vi.fn((budget: FrameBudget) => {
    budgets.push(budget);
    return true;
  });
  return { budgets, runner };
}

function counts(budgets: FrameBudget[]): number[] {
  return budgets.map((b) => (b.kind === "count" ? b.count : Number.NaN));
}

function started(speed: Speed) {
  const rec = recorder();
  const loop = new RunLoop(rec.runner, speed);
  loop.start();
  return { ...rec, loop };
}

describe("RunLoop: 始めと終わり", () => {
  it("作っただけでは動かない", () => {
    const { runner } = recorder();
    const loop = new RunLoop(runner, 10);
    expect(loop.running).toBe(false);
    expect(frames.pending).toBe(0);
  });

  it("start でフレームを頼み、running になる", () => {
    const { loop } = started(10);
    expect(loop.running).toBe(true);
    expect(frames.pending).toBe(1);
  });

  it("start を 2 回呼んでも、ループは 1 つ", () => {
    const { loop } = started(10);
    loop.start();
    expect(frames.pending).toBe(1);
  });

  it("最初のフレームは時刻を覚えるだけで、命令は進めない", () => {
    const { runner } = started(10);
    frames.frame(1000);
    expect(runner).not.toHaveBeenCalled();
    expect(frames.pending).toBe(1);
  });

  it("stop で止まり、頼んだフレームは取り消される", () => {
    const { loop, runner } = started(10);
    frames.frame(0);
    loop.stop();
    expect(loop.running).toBe(false);
    expect(frames.pending).toBe(0);
    expect(runner).not.toHaveBeenCalled();
  });

  it("runner が false を返したら、次のフレームを頼まない", () => {
    const loop = new RunLoop(() => false, 10);
    loop.start();
    frames.frame(0);
    frames.frame(50);
    expect(loop.running).toBe(false);
    expect(frames.pending).toBe(0);
  });

  it("runner の中で stop が呼ばれたら、次のフレームを頼まない", () => {
    const loop: RunLoop = new RunLoop(() => {
      loop.stop();
      return true;
    }, 10);
    loop.start();
    frames.frame(0);
    frames.frame(50);
    expect(loop.running).toBe(false);
    expect(frames.pending).toBe(0);
  });
});

describe("RunLoop: 速さを指定したとき", () => {
  it("10 命令/秒で 100ms たったら 1 命令", () => {
    const { budgets } = started(10);
    frames.frame(0);
    frames.frame(100);
    frames.frame(200);
    expect(counts(budgets)).toEqual([1, 1]);
  });

  it("5 命令/秒で 100ms ごとなら、2 フレームに 1 命令", () => {
    const { budgets } = started(5);
    frames.frame(0);
    for (const t of [100, 200, 300, 400]) frames.frame(t);
    expect(counts(budgets)).toEqual([0, 1, 0, 1]);
  });

  it("1 命令/秒で 100ms ごとなら、およそ 10 フレームに 1 命令", () => {
    const { budgets } = started(1);
    frames.frame(0);
    for (let t = 100; t <= 3000; t += 100) frames.frame(t);
    const c = counts(budgets);
    expect(c).toHaveLength(30);
    expect(c.every((n) => n === 0 || n === 1)).toBe(true);
    // 0.1 ずつ足すので、小数の誤差で 1 フレーム遅れることがある。3 秒で 2 か 3 命令
    expect(c.reduce((x, y) => x + y, 0)).toBeGreaterThanOrEqual(2);
    expect(c.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(3);
  });

  it("端数は持ち越す（10 命令/秒で 30ms ごと）", () => {
    const { budgets } = started(10);
    frames.frame(0);
    for (const t of [30, 60, 90, 120, 150, 180, 210]) frames.frame(t);
    // 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1 → 整数の部分が増えたフレームで 1 命令
    expect(counts(budgets)).toEqual([0, 0, 0, 1, 0, 0, 1]);
  });

  it("長い間フレームが来なくても、溜まった分をまとめて実行しない（経過時間の上限）", () => {
    const { budgets } = started(10);
    frames.frame(0);
    frames.frame(10_000);
    // 10 秒 × 10 命令/秒 = 100 命令にはしない
    expect(counts(budgets)[0]).toBeGreaterThan(0);
    expect(counts(budgets)[0]).toBeLessThan(100);
  });

  it("速さを変えたら、次のフレームは時刻を覚えるだけ", () => {
    const { budgets, loop } = started(10);
    frames.frame(0);
    frames.frame(100);
    loop.speed = 5;
    expect(loop.speed).toBe(5);
    frames.frame(1000);
    frames.frame(1100);
    frames.frame(1200);
    expect(counts(budgets)).toEqual([1, 0, 1]);
  });

  it("速さを変えたら、持ち越しの値も戻す", () => {
    const { budgets, loop } = started(10);
    frames.frame(0);
    frames.frame(90); // 0.9 を持ち越す
    loop.speed = 10;
    frames.frame(100);
    frames.frame(110); // 持ち越しが残っていれば 1.0 で 1 命令になる
    expect(counts(budgets)).toEqual([0, 0]);
  });

  it("止めてから始め直したら、最初のフレームは時刻を覚えるだけで、持ち越しも戻っている", () => {
    const { budgets, loop } = started(10);
    frames.frame(0);
    frames.frame(90); // 0.9 を持ち越す
    loop.stop();
    loop.start();
    frames.frame(5000);
    frames.frame(5010); // 持ち越しが残っていれば 1.0 で 1 命令になる
    expect(counts(budgets)).toEqual([0, 0]);
  });

  it("runner が止めた後に始め直しても、最初のフレームは時刻を覚えるだけ", () => {
    let calls = 0;
    const budgets: FrameBudget[] = [];
    const loop = new RunLoop((b) => {
      budgets.push(b);
      calls++;
      return calls !== 1;
    }, 10);
    loop.start();
    frames.frame(0);
    frames.frame(100); // ここで止まる
    loop.start();
    frames.frame(5000);
    frames.frame(5100);
    expect(counts(budgets)).toEqual([1, 1]);
  });
});

describe("RunLoop: 最大", () => {
  it("命令の数ではなく、時刻の期限で渡す（1 フレームに約 8ms）", () => {
    const { budgets } = started("max");
    frames.frame(0);
    frames.frame(16);
    expect(budgets).toHaveLength(1);
    const budget = budgets[0];
    expect(budget?.kind).toBe("deadline");
    if (budget?.kind === "deadline") {
      expect(budget.deadline).toBeGreaterThan(16);
      expect(budget.deadline).toBeLessThanOrEqual(16 + 16);
    }
  });

  it("実行中に最大へ変えても、続けて動く", () => {
    const { budgets, loop } = started(10);
    frames.frame(0);
    loop.speed = "max";
    frames.frame(16);
    frames.frame(32);
    expect(budgets.map((b) => b.kind)).toEqual(["deadline"]);
    expect(loop.running).toBe(true);
  });
});
