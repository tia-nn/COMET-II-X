// SimController（docs/design/frontend.md 2.1 節、2.3 節、3 章 実行の制御、3.5 節 ブレークポイント）。
// コアは本物の Machine（sim/dist/ の出力）を使い、requestAnimationFrame だけを差し替えてフレームを手で進める。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimController } from "#/sim/SimController";
import { type Frames, installFrames } from "#/sim/test/frames";

// ---- テストのプログラム（$readmemh。リセット時の PR は #0010、SP は #E000。CPU 仕様 5.7 節） ----

/** 終わらない数え上げ。#0010 と #0012 を交互に実行する。 */
const COUNTER = `
@0010
1211 // 0010: LAD  GR1,#0001,GR1
0001
6400 // 0012: JUMP #0010
0010
`;

/** #0030 に書いてから、終了コード 5 で電源オフ。4 命令で止まる。 */
const STORE = `
@0010
1210 // 0010: LAD  GR1,#1234
1234
1110 // 0012: ST   GR1,#0030
0030
1200 // 0014: LAD  GR0,#0005
0005
1100 // 0016: ST   GR0,#FF01
FF01
@0030
0007 // 0030: 初めの値
`;

// 段階 2 では、不正命令は停止せず、ベクタ 0 のトラップになる（CPU 仕様 2.4 節、シミュレータ仕様 2.2 節）。
// リセット時の VTB は 0 なので、ベクタ表は 0000 番地から（CPU 仕様 5.7 節）。リセット直後は特権モードなので、進入で SP は切り替わらない（CPU 仕様 2.5 節）。

/** 1 命令目が不正命令（OP #FF はない）。ベクタ 0 のハンドラ（#0030）は、終了コード 7 で電源オフ。 */
const ILLEGAL = `
@0000
0030 // 0000: ベクタ 0（不正命令）
@0010
FF00 // 0010: 不正命令
@0030
1200 // 0030: LAD  GR0,#0007
0007
1100 // 0032: ST   GR0,#FF01
FF01
`;

/** ベクタ 0 が不正命令そのものを指す。命令が 1 つも完了しないまま、フォールトへの進入が続く（docs/design/simulator.md 3.5 節）。 */
const FAULT_LOOP = `
@0000
0010 // 0000: ベクタ 0（不正命令）
@0010
FF00 // 0010: 不正命令
`;

/** SVC #0001。ベクタ 4 のハンドラ（#0040）は、終了コード 0 で電源オフ。 */
const SVC = `
@0004
0040 // 0004: ベクタ 4（SVC）
@0010
F000 // 0010: SVC  #0001
0001
@0040
1100 // 0040: ST   GR0,#FF01
FF01
`;

/** ILLEGAL を 1 ステップ進めたときのトラップの行。積むのは進入前の SP、FR、PR（その命令）、命令の第 1 ワード。 */
const ILLEGAL_TRAP = "TRAP V=00 PR=0030 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0000,DFFD:0010,DFFC:FF00";

/** 3 行目が形式の誤り。 */
const BAD = `@0010
1200
zz
`;

let frames: Frames;
let onRunError: ReturnType<typeof vi.fn<(e: unknown) => void>>;
let sim: SimController;

beforeEach(() => {
  frames = installFrames();
  onRunError = vi.fn<(e: unknown) => void>();
  sim = new SimController(onRunError);
});

afterEach(() => {
  sim.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 1,000 命令/秒で実行を始め、最初のフレーム（時刻を覚えるだけ）を進める。続けて ms ごとに進めたいときは advance を使う。 */
let clock = 0;
function startRun(speed: "10" | "1000" | "max" = "1000") {
  sim.setSpeed(speed);
  sim.run();
  clock += 1000;
  frames.frame(clock);
}

/** ms だけたったフレームを 1 つ進める。 */
function advance(ms: number) {
  clock += ms;
  frames.frame(clock);
}

function traceLines(): string[] {
  const trace = sim.getTrace();
  return Array.from({ length: trace.length }, (_, i) => trace.at(i) ?? "<undefined>");
}

describe("はじめの状態", () => {
  it("リセット時の状態で、何も開いていない", () => {
    expect(sim.machine.getPR()).toBe(0x0010);
    expect(sim.machine.getSP()).toBe(0xe000);
    expect(sim.machine.getInstructionCount()).toBe(0);
    expect(sim.machine.isHalted()).toBe(false);
    expect(sim.getControlState()).toBe("paused");
    expect(sim.getFileName()).toBeUndefined();
    expect(sim.getImageText()).toBeUndefined();
    expect(sim.getLoadError()).toBeUndefined();
    expect(sim.getBreakpoints().size).toBe(0);
    expect(sim.getTrace().length).toBe(0);
  });

  it("速さの初期値は 10 命令/秒", () => {
    expect(sim.getSpeed()).toBe("10");
  });

  it("開く前でも、ステップと実行ができる（メモリは 0 なので NOP が並ぶ）", () => {
    sim.step();
    expect(sim.machine.getInstructionCount()).toBe(1);
    expect(sim.machine.getPR()).toBe(0x0011);
    startRun();
    advance(10);
    expect(sim.machine.getInstructionCount()).toBe(11);
  });

  it("開く前のリセットは、CPU のリセットだけ", () => {
    sim.step();
    sim.reset();
    expect(sim.machine.getInstructionCount()).toBe(0);
    expect(sim.machine.getPR()).toBe(0x0010);
  });
});

describe("開く（3.3 節）", () => {
  it("イメージを読み込み、名前と文字列を覚える", () => {
    sim.open("store.hex", STORE);
    expect(sim.getFileName()).toBe("store.hex");
    expect(sim.getImageText()).toBe(STORE);
    expect(sim.machine.peekMemory(0x0010)).toBe(0x1210);
    expect(sim.machine.peekMemory(0x0030)).toBe(0x0007);
    expect(sim.getLoadError()).toBeUndefined();
  });

  it("CPU をリセットする", () => {
    sim.open("counter.hex", COUNTER);
    sim.step();
    sim.step();
    sim.step();
    sim.open("store.hex", STORE);
    expect(sim.machine.getPR()).toBe(0x0010);
    expect(sim.machine.getGR(1)).toBe(0);
    expect(sim.machine.getInstructionCount()).toBe(0);
  });

  it("電源オフの停止も解ける", () => {
    sim.open("store.hex", STORE);
    for (let i = 0; i < 4; i++) sim.step();
    expect(sim.machine.getHaltReason()).toBe(1);
    sim.open("store.hex", STORE);
    expect(sim.machine.isHalted()).toBe(false);
  });

  it("前のイメージの書かれていない番地は 0 になる", () => {
    sim.open("store.hex", STORE);
    sim.open("counter.hex", COUNTER);
    expect(sim.machine.peekMemory(0x0030)).toBe(0);
    expect(sim.machine.peekMemory(0x0014)).toBe(0);
  });

  it("ブレークポイントとトレースを消す", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    sim.step();
    expect(sim.getTrace().length).toBe(1);
    sim.open("counter.hex", COUNTER);
    expect(sim.getBreakpoints().size).toBe(0);
    expect(sim.getTrace().length).toBe(0);
  });

  it("実行中に開いたら、一時停止中になる", () => {
    sim.open("counter.hex", COUNTER);
    startRun();
    sim.open("store.hex", STORE);
    expect(sim.getControlState()).toBe("paused");
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(0);
  });

  it("ブレークポイントで止まっていても、開いたら一時停止中になる", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    startRun();
    advance(50);
    expect(sim.getControlState()).toBe("breakpoint");
    sim.open("counter.hex", COUNTER);
    expect(sim.getControlState()).toBe("paused");
  });

  describe("形式の誤り", () => {
    function prepare() {
      sim.open("store.hex", STORE);
      sim.step();
      sim.step(); // #0030 に #1234 を書いた
      sim.toggleBreakpoint(0x0014);
    }

    it("誤りの行と開けなかったファイルの名前を残す（行は 1 から数える）", () => {
      prepare();
      sim.open("bad.hex", BAD);
      const error = sim.getLoadError();
      expect(error?.fileName).toBe("bad.hex");
      expect(error?.line).toBe(3);
      expect(typeof error?.message).toBe("string");
    });

    it("覚えているイメージ、メモリ、CPU、ブレークポイント、トレースを変えない", () => {
      prepare();
      const before = traceLines();
      sim.open("bad.hex", BAD);
      expect(sim.getFileName()).toBe("store.hex");
      expect(sim.getImageText()).toBe(STORE);
      expect(sim.machine.peekMemory(0x0010)).toBe(0x1210);
      expect(sim.machine.peekMemory(0x0030)).toBe(0x1234);
      expect(sim.machine.getPR()).toBe(0x0014);
      expect(sim.machine.getGR(1)).toBe(0x1234);
      expect(sim.machine.getInstructionCount()).toBe(2);
      expect([...sim.getBreakpoints()]).toEqual([0x0014]);
      expect(traceLines()).toEqual(before);
    });

    it("誤りの後のリセットは、前のイメージで読み直す", () => {
      prepare();
      sim.open("bad.hex", BAD);
      sim.reset();
      expect(sim.machine.peekMemory(0x0030)).toBe(0x0007);
      expect(sim.machine.peekMemory(0x0010)).toBe(0x1210);
    });

    it("次に開けたら、誤りは消える", () => {
      prepare();
      sim.open("bad.hex", BAD);
      sim.open("counter.hex", COUNTER);
      expect(sim.getLoadError()).toBeUndefined();
      expect(sim.getFileName()).toBe("counter.hex");
    });

    it("まだ何も開いていないときに誤っても、開いていないまま", () => {
      sim.open("bad.hex", BAD);
      expect(sim.getFileName()).toBeUndefined();
      expect(sim.getImageText()).toBeUndefined();
      expect(sim.getLoadError()?.fileName).toBe("bad.hex");
    });
  });
});

describe("リセット（3.4 節）: メモリの読み直しの後に CPU のリセット", () => {
  it("プログラムが書いたメモリを、開いたイメージの値に戻す", () => {
    sim.open("store.hex", STORE);
    sim.step();
    sim.step();
    expect(sim.machine.peekMemory(0x0030)).toBe(0x1234);
    sim.reset();
    expect(sim.machine.peekMemory(0x0030)).toBe(0x0007);
  });

  it("レジスタと命令の数をリセット時に戻し、トレースを消す", () => {
    sim.open("store.hex", STORE);
    sim.step();
    sim.step();
    sim.reset();
    expect(sim.machine.getPR()).toBe(0x0010);
    expect(sim.machine.getGR(1)).toBe(0);
    expect(sim.machine.getInstructionCount()).toBe(0);
    expect(sim.getTrace().length).toBe(0);
  });

  it("電源オフの停止を解く", () => {
    sim.open("store.hex", STORE);
    for (let i = 0; i < 4; i++) sim.step();
    expect(sim.machine.isHalted()).toBe(true);
    sim.reset();
    expect(sim.machine.isHalted()).toBe(false);
    sim.step();
    expect(sim.machine.getInstructionCount()).toBe(1);
  });

  it("トラップへ進入した後も、PR、SP、FR をリセット時の値に戻す", () => {
    sim.open("illegal.hex", ILLEGAL);
    sim.step();
    expect(sim.machine.getPR()).toBe(0x0030);
    expect(sim.machine.getSP()).toBe(0xdffc);
    sim.reset();
    expect(sim.machine.isHalted()).toBe(false);
    expect(sim.machine.getPR()).toBe(0x0010);
    expect(sim.machine.getSP()).toBe(0xe000);
    expect(sim.machine.getFR()).toBe(0);
    expect(sim.getTrace().length).toBe(0);
  });

  it("ブレークポイントは残す", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    sim.reset();
    expect([...sim.getBreakpoints()]).toEqual([0x0012]);
  });

  it("ファイルの名前とイメージは変えない", () => {
    sim.open("store.hex", STORE);
    sim.reset();
    expect(sim.getFileName()).toBe("store.hex");
    expect(sim.getImageText()).toBe(STORE);
  });

  it("実行中なら先に一時停止にする", () => {
    sim.open("counter.hex", COUNTER);
    startRun();
    advance(50);
    sim.reset();
    expect(sim.getControlState()).toBe("paused");
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(0);
  });

  it("ブレークポイントで止まっていたら、一時停止中にする", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    startRun();
    advance(50);
    expect(sim.getControlState()).toBe("breakpoint");
    sim.reset();
    expect(sim.getControlState()).toBe("paused");
  });
});

describe("ステップ（3.3 節）", () => {
  it("1 命令を実行する", () => {
    sim.open("store.hex", STORE);
    sim.step();
    expect(sim.machine.getInstructionCount()).toBe(1);
    expect(sim.machine.getPR()).toBe(0x0012);
    expect(sim.machine.getGR(1)).toBe(0x1234);
  });

  it("ブレークポイントを見ない", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0010);
    sim.toggleBreakpoint(0x0012);
    sim.step();
    sim.step();
    sim.step();
    expect(sim.machine.getInstructionCount()).toBe(3);
  });

  it("実行中に押したら、一時停止中にして 1 命令だけ進める", () => {
    sim.open("counter.hex", COUNTER);
    startRun();
    advance(10);
    const count = sim.machine.getInstructionCount();
    sim.step();
    expect(sim.getControlState()).toBe("paused");
    expect(sim.machine.getInstructionCount()).toBe(count + 1);
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(count + 1);
  });

  it("ブレークポイントで止まっているときに押したら、一時停止中になる", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    startRun();
    advance(50);
    sim.step();
    expect(sim.getControlState()).toBe("paused");
    expect(sim.machine.getPR()).toBe(0x0010);
  });

  it("コアが停止していたら何もしない", () => {
    sim.open("store.hex", STORE);
    for (let i = 0; i < 4; i++) sim.step();
    sim.step();
    expect(sim.machine.getInstructionCount()).toBe(4);
    expect(sim.machine.getHaltReason()).toBe(1);
    expect(sim.machine.getExitCode()).toBe(5);
  });
});

describe("実行（3.2 節、3.3 節）", () => {
  it("状態を実行中にする", () => {
    sim.open("counter.hex", COUNTER);
    sim.run();
    expect(sim.getControlState()).toBe("running");
  });

  it("最初のフレームでは進めず、その後は経過時間 × 速さだけ進める", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    expect(sim.machine.getInstructionCount()).toBe(0);
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(50);
    advance(30);
    expect(sim.machine.getInstructionCount()).toBe(80);
  });

  it("10 命令/秒なら 100ms で 1 命令", () => {
    sim.open("counter.hex", COUNTER);
    startRun("10");
    advance(100);
    expect(sim.machine.getInstructionCount()).toBe(1);
  });

  it("ブレークポイントがあっても、届かなければ同じだけ進む", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0100);
    startRun("1000");
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(50);
    expect(sim.getControlState()).toBe("running");
  });

  it("実行中に押しても、ループは 1 つのまま", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    sim.run();
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(50);
  });

  it("最大では、1 フレームで進めて実行中のまま続ける", () => {
    sim.open("counter.hex", COUNTER);
    frames.setNowStep(1);
    startRun("max");
    advance(16);
    const first = sim.machine.getInstructionCount();
    expect(first).toBeGreaterThan(0);
    expect(sim.getControlState()).toBe("running");
    advance(16);
    expect(sim.machine.getInstructionCount()).toBeGreaterThan(first);
  });

  it("最大でも、ブレークポイントで止まる", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    frames.setNowStep(1);
    startRun("max");
    advance(16);
    expect(sim.getControlState()).toBe("breakpoint");
    expect(sim.machine.getPR()).toBe(0x0012);
  });

  it("コアが停止していたら、実行中にしない", () => {
    sim.open("store.hex", STORE);
    for (let i = 0; i < 4; i++) sim.step();
    sim.run();
    expect(sim.getControlState()).toBe("paused");
    expect(frames.pending).toBe(0);
  });

  describe("コアが停止したら（3.3 節）", () => {
    it("電源オフでループを止める", () => {
      sim.open("store.hex", STORE);
      startRun("1000");
      advance(50);
      expect(sim.machine.getHaltReason()).toBe(1);
      expect(sim.machine.getExitCode()).toBe(5);
      expect(sim.machine.getInstructionCount()).toBe(4);
      expect(sim.getControlState()).not.toBe("running");
      expect(frames.pending).toBe(0);
    });

    it("ブレークポイントを置いていても、電源オフでループを止める", () => {
      sim.open("store.hex", STORE);
      sim.toggleBreakpoint(0x0100);
      startRun("1000");
      advance(50);
      expect(sim.machine.getHaltReason()).toBe(1);
      expect(sim.getControlState()).not.toBe("running");
      expect(frames.pending).toBe(0);
    });

    it("不正命令ではループを止めず、トラップのハンドラを続ける", () => {
      sim.open("illegal.hex", ILLEGAL);
      startRun("1000");
      advance(50);
      // ハンドラの 2 命令で電源オフ。フォールトは命令の数に数えない
      expect(sim.machine.getHaltReason()).toBe(1);
      expect(sim.machine.getExitCode()).toBe(7);
      expect(sim.machine.getInstructionCount()).toBe(2);
      expect(sim.getControlState()).not.toBe("running");
      expect(frames.pending).toBe(0);
    });

    it("命令が完了しないフォールトの繰り返しでも、ステップで数えて進め、ループを続ける（docs/design/simulator.md 3.5 節）", () => {
      sim.open("fault-loop.hex", FAULT_LOOP);
      startRun("1000");
      advance(10);
      // 1,000 ステップ/秒で 10ms なので 10 ステップ。どれもトラップへの進入
      expect(sim.machine.getInstructionCount()).toBe(0);
      expect(sim.machine.isHalted()).toBe(false);
      expect(sim.getControlState()).toBe("running");
      expect(frames.pending).toBe(1);
      expect(traceLines()).toHaveLength(10);
      expect(traceLines().every((line) => line.startsWith("TRAP V=00 PR=0010 "))).toBe(true);
      // 進入のたびに 4 ワード積む
      expect(sim.machine.getSP()).toBe((0xe000 - 4 * 10) & 0xffff);
    });

    it("最大でも、電源オフでループを止める", () => {
      sim.open("store.hex", STORE);
      frames.setNowStep(1);
      startRun("max");
      advance(16);
      expect(sim.machine.getHaltReason()).toBe(1);
      expect(sim.getControlState()).not.toBe("running");
      expect(frames.pending).toBe(0);
    });
  });
});

describe("一時停止（3.3 節）", () => {
  it("ループを止め、一時停止中にする", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    advance(50);
    sim.pause();
    expect(sim.getControlState()).toBe("paused");
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(50);
  });

  it("続けて実行したら、最初のフレームは時刻を覚えるだけ（溜まった分を進めない）", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    advance(50);
    sim.pause();
    clock += 5000;
    sim.run();
    advance(0);
    expect(sim.machine.getInstructionCount()).toBe(50);
    advance(20);
    expect(sim.machine.getInstructionCount()).toBe(70);
  });

  it("ブレークポイントで止まっているときも、一時停止中にする", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    startRun();
    advance(50);
    expect(sim.getControlState()).toBe("breakpoint");
    sim.pause();
    expect(sim.getControlState()).toBe("paused");
    expect(sim.machine.getPR()).toBe(0x0012);
    expect(sim.machine.getInstructionCount()).toBe(1);
    expect([...sim.getBreakpoints()]).toEqual([0x0012]);
  });

  it("ブレークポイントで止まっているときに押したら、版が上がる", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    startRun();
    advance(50);
    const v = sim.getVersion();
    sim.pause();
    expect(sim.getVersion()).toBeGreaterThan(v);
  });
});

describe("速さの変更（3.2 節、3.3 節）", () => {
  it("実行中でもその場で変わり、次のフレームは時刻を覚えるだけ", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    advance(50);
    sim.setSpeed("10");
    expect(sim.getSpeed()).toBe("10");
    expect(sim.getControlState()).toBe("running");
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(50);
    advance(100);
    expect(sim.machine.getInstructionCount()).toBe(51);
  });
});

describe("ブレークポイント（3.5 節）", () => {
  it("置いて、もう一度で外す", () => {
    sim.toggleBreakpoint(0x0012);
    expect([...sim.getBreakpoints()]).toEqual([0x0012]);
    sim.toggleBreakpoint(0x0020);
    expect([...sim.getBreakpoints()].sort()).toEqual([0x0012, 0x0020]);
    sim.toggleBreakpoint(0x0012);
    expect([...sim.getBreakpoints()]).toEqual([0x0020]);
  });

  it("PR がブレークポイントの番地になったら、その命令を実行する前に止め、状態をブレークポイントにする", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    startRun("1000");
    advance(50);
    expect(sim.getControlState()).toBe("breakpoint");
    expect(sim.machine.getPR()).toBe(0x0012);
    expect(sim.machine.getInstructionCount()).toBe(1);
    expect(sim.machine.isHalted()).toBe(false);
    expect(frames.pending).toBe(0);
  });

  it("ブレークポイントから続けたら、最初の 1 命令はブレークポイントを見ない", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    startRun("1000");
    advance(50);
    startRun("1000");
    advance(50);
    // #0012 → #0010 → #0012 で止まる
    expect(sim.getControlState()).toBe("breakpoint");
    expect(sim.machine.getInstructionCount()).toBe(3);
  });

  it("開いた直後の PR にブレークポイントがあっても、最初の 1 命令は進む", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0010);
    startRun("1000");
    advance(50);
    expect(sim.getControlState()).toBe("breakpoint");
    expect(sim.machine.getPR()).toBe(0x0010);
    expect(sim.machine.getInstructionCount()).toBe(2);
  });

  it("ステップでブレークポイントの番地に着いた後に実行しても、すぐには止まらない", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    sim.step();
    expect(sim.machine.getPR()).toBe(0x0012);
    startRun("1000");
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(3);
    expect(sim.getControlState()).toBe("breakpoint");
  });

  it("一時停止の後にブレークポイントの番地から続けても、最初の 1 命令は進む", () => {
    sim.open("counter.hex", COUNTER);
    startRun("10");
    advance(100); // #0010 を実行して PR = #0012
    sim.pause();
    sim.toggleBreakpoint(0x0012);
    startRun("1000");
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(3);
    expect(sim.getControlState()).toBe("breakpoint");
  });

  it("最初の 1 命令は、命令を進めないフレームをまたいでもブレークポイントを見ない", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0010);
    startRun("10");
    advance(30); // 0.3 命令: まだ進めない
    advance(30);
    advance(50); // 1.1 命令: ここで 1 命令目
    expect(sim.machine.getInstructionCount()).toBe(1);
    expect(sim.getControlState()).toBe("running");
  });

  it("実行中に、今の PR に置いたブレークポイントでも、次のフレームの初めに止まる（最初の 1 命令はもう済んでいる）", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    advance(5); // #0010、#0012、#0010、#0012、#0010 を実行して PR = #0012
    expect(sim.machine.getPR()).toBe(0x0012);
    sim.toggleBreakpoint(0x0012);
    advance(50);
    expect(sim.getControlState()).toBe("breakpoint");
    expect(sim.machine.getPR()).toBe(0x0012);
    expect(sim.machine.getInstructionCount()).toBe(5);
  });

  it("第 2 ワードの番地のブレークポイントは、そこへ分岐しない限り止まらない", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0011);
    sim.toggleBreakpoint(0x0013);
    startRun("1000");
    advance(50);
    expect(sim.getControlState()).toBe("running");
    expect(sim.machine.getInstructionCount()).toBe(50);
  });
});

describe("トレース（3.6 節）", () => {
  it("命令ごとに 1 行を、コアから受け取った文字列のまま持つ", () => {
    sim.open("store.hex", STORE);
    sim.step();
    sim.step();
    const lines = traceLines();
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^#1 PR=0010 IW=1210,1234 /);
    expect(lines[1]).toMatch(/^#2 PR=0012 IW=1110,0030 .* MW=0030:1234$/);
  });

  it("実行中の命令も、止まったときの HALT の行も持つ", () => {
    sim.open("store.hex", STORE);
    startRun("1000");
    advance(50);
    const lines = traceLines();
    expect(lines).toHaveLength(5);
    expect(lines[3]).toMatch(/^#4 PR=0016 /);
    expect(lines[4]).toBe("HALT POWEROFF");
  });

  it("不正命令では、命令の行を出さず、トラップの行だけを持つ（シミュレータ仕様 2.3 節）", () => {
    sim.open("illegal.hex", ILLEGAL);
    sim.step();
    expect(traceLines()).toEqual([ILLEGAL_TRAP]);
    expect(sim.machine.getInstructionCount()).toBe(0);
  });

  it("ステップは、フォールトでのトラップへの進入 1 回で 1 つ進む。続くハンドラの命令の通し番号は 1 から", () => {
    sim.open("illegal.hex", ILLEGAL);
    sim.step();
    sim.step();
    const lines = traceLines();
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(ILLEGAL_TRAP);
    expect(lines[1]).toMatch(/^#1 PR=0030 IW=1200,0007 GR=0007,0000,0000,0000,0000,0000,0000,0000 SP=DFFC FR=00 MW=-$/);
  });

  it("SVC は、1 ステップで命令の行とトラップの行を続けて持つ。積む PR は次の命令、付随情報は実効アドレス", () => {
    sim.open("svc.hex", SVC);
    sim.step();
    expect(traceLines()).toEqual([
      "#1 PR=0010 IW=F000,0001 GR=0000,0000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
      "TRAP V=04 PR=0040 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0000,DFFD:0012,DFFC:0001",
    ]);
    expect(sim.machine.getInstructionCount()).toBe(1);
    sim.step();
    expect(sim.machine.getHaltReason()).toBe(1);
    expect(traceLines().slice(2)).toEqual(["#2 PR=0040 IW=1100,FF01 GR=0000,0000,0000,0000,0000,0000,0000,0000 SP=DFFC FR=00 MW=FF01:0000", "HALT POWEROFF"]);
  });

  it("ブレークポイントを置いて 1 命令ずつ進めても、行は同じ", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    advance(6);
    const plain = traceLines();
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0100);
    startRun("1000");
    advance(6);
    expect(traceLines()).toEqual(plain);
    expect(plain).toHaveLength(6);
  });

  it("最新の行だけを持ち、いちばん古い行から捨てる", () => {
    sim.open("counter.hex", COUNTER);
    startRun("max");
    frames.setNowStep(1);
    for (let i = 0; i < 20 && sim.machine.getInstructionCount() < 30_000; i++) advance(16);
    sim.pause();
    const count = sim.machine.getInstructionCount();
    const trace = sim.getTrace();
    expect(count).toBeGreaterThan(trace.length);
    expect(trace.at(trace.length - 1)).toMatch(new RegExp(`^#${count} `));
    expect(trace.at(0)).toMatch(new RegExp(`^#${count - trace.length + 1} `));
  });
});

describe("版の番号と購読（3.1 節）", () => {
  it("操作のたびに版が上がり、購読した関数が呼ばれる", () => {
    const listener = vi.fn();
    sim.subscribe(listener);
    const v0 = sim.getVersion();
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0012);
    sim.setSpeed("1000");
    sim.step();
    sim.reset();
    expect(sim.getVersion()).toBeGreaterThanOrEqual(v0 + 5);
    expect(listener.mock.calls.length).toBeGreaterThanOrEqual(5);
  });

  it("開けなかったときも版が上がる（誤りを画面に出すため）", () => {
    const v0 = sim.getVersion();
    sim.open("bad.hex", BAD);
    expect(sim.getVersion()).toBeGreaterThan(v0);
  });

  it("実行中は、命令を進めたフレームで版が上がり、1 フレームに 1 回までにとどまる", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    const listener = vi.fn();
    sim.subscribe(listener);
    for (let i = 0; i < 5; i++) {
      const v = sim.getVersion();
      listener.mockClear();
      advance(16);
      expect(sim.getVersion()).toBeGreaterThan(v);
      expect(sim.getVersion() - v).toBeLessThanOrEqual(1);
      expect(listener.mock.calls.length).toBeLessThanOrEqual(1);
    }
  });

  it("購読を外したら呼ばれない", () => {
    const listener = vi.fn();
    const unsubscribe = sim.subscribe(listener);
    unsubscribe();
    sim.step();
    expect(listener).not.toHaveBeenCalled();
  });

  it("subscribe と getVersion は、取り出して呼んでも動く（useSyncExternalStore に渡すため）", () => {
    const { subscribe, getVersion } = sim;
    const listener = vi.fn();
    subscribe(listener);
    const v = getVersion();
    sim.step();
    expect(getVersion()).toBeGreaterThan(v);
    expect(listener).toHaveBeenCalled();
  });
});

describe("想定外の例外（3.2 節）", () => {
  it("実行中に投げたら、ループを止めて一時停止中にし、知らせる", () => {
    sim.open("counter.hex", COUNTER);
    const error = new Error("boom");
    vi.spyOn(sim.machine, "run").mockImplementation(() => {
      throw error;
    });
    vi.spyOn(sim.machine, "step").mockImplementation(() => {
      throw error;
    });
    startRun("1000");
    advance(50);
    expect(sim.getControlState()).toBe("paused");
    expect(frames.pending).toBe(0);
    expect(onRunError).toHaveBeenCalledTimes(1);
    expect(onRunError).toHaveBeenCalledWith(error);
  });

  it("ブレークポイントを置いて実行中に投げても同じ", () => {
    sim.open("counter.hex", COUNTER);
    sim.toggleBreakpoint(0x0100);
    const error = new Error("boom");
    vi.spyOn(sim.machine, "run").mockImplementation(() => {
      throw error;
    });
    vi.spyOn(sim.machine, "step").mockImplementation(() => {
      throw error;
    });
    startRun("1000");
    advance(50);
    expect(sim.getControlState()).toBe("paused");
    expect(frames.pending).toBe(0);
    expect(onRunError).toHaveBeenCalledWith(error);
  });

  it("ステップで投げたら、一時停止中にして知らせる", () => {
    sim.open("counter.hex", COUNTER);
    const error = new Error("boom");
    vi.spyOn(sim.machine, "step").mockImplementation(() => {
      throw error;
    });
    expect(() => sim.step()).not.toThrow();
    expect(sim.getControlState()).toBe("paused");
    expect(onRunError).toHaveBeenCalledWith(error);
  });

  it("知らせた後も、版が上がる", () => {
    sim.open("counter.hex", COUNTER);
    vi.spyOn(sim.machine, "step").mockImplementation(() => {
      throw new Error("boom");
    });
    const v = sim.getVersion();
    sim.step();
    expect(sim.getVersion()).toBeGreaterThan(v);
  });
});

describe("dispose と activate（2.3 節）", () => {
  it("dispose でループを止める", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    sim.dispose();
    expect(sim.getControlState()).not.toBe("running");
    expect(frames.pending).toBe(0);
    advance(50);
    expect(sim.machine.getInstructionCount()).toBe(0);
  });

  it("dispose でトレースのリスナーを外す", () => {
    sim.open("counter.hex", COUNTER);
    sim.dispose();
    sim.step();
    expect(sim.getTrace().length).toBe(0);
  });

  it("dispose の後に activate したら、ループもトレースも元どおり動く（StrictMode のマウントし直し）", () => {
    sim.open("counter.hex", COUNTER);
    sim.dispose();
    sim.activate();
    sim.step();
    expect(sim.getTrace().length).toBe(1);
    startRun("1000");
    advance(50);
    expect(sim.getControlState()).toBe("running");
    expect(sim.machine.getInstructionCount()).toBe(51);
  });

  it("activate を重ねて呼んでも、トレースの行は 1 回ずつ", () => {
    sim.activate();
    sim.activate();
    sim.open("counter.hex", COUNTER);
    sim.step();
    expect(sim.getTrace().length).toBe(1);
  });
});

/**
 * STC で KSP と VTB を書き（CPU 仕様 3.3 節。番号は VTB が 1、KSP が 2）、終了コード 0 で電源オフ。
 * VTB の下位 4 ビットは書いても 0 になる。
 */
const STC = `
@0010
1210 // 0010: LAD  GR1,#D000
D000
9112 // 0012: STC  GR1,KSP
1210 // 0013: LAD  GR1,#0105
0105
9111 // 0015: STC  GR1,VTB
1100 // 0016: ST   GR0,#FF01
FF01
`;

/** LAD のあと SVC でトラップ 4 へ。ハンドラ（#0040）は GR2 に書いてから、終了コード 0 で電源オフ。 */
const SNAP = `
@0004
0040 // 0004: ベクタ 4（SVC）
@0010
1210 // 0010: LAD  GR1,#0005
0005
F000 // 0012: SVC  #0001
0001
@0040
1220 // 0040: LAD  GR2,#0007
0007
1100 // 0042: ST   GR0,#FF01
FF01
`;

/** EI のあとタイマーに 3 を書き、LAD を続ける。どれかの LAD の後でタイマーの割り込み（ベクタ 8）を受け付ける。 */
const INTR = `
@0008
0050 // 0008: ベクタ 8（タイマー）
@0010
A100 // 0010: EI
1210 // 0011: LAD  GR1,#0003
0003
1110 // 0013: ST   GR1,#FF00
FF00
1220 // 0015: LAD  GR2,#0001
0001
1230 // 0017: LAD  GR3,#0002
0002
1240 // 0019: LAD  GR4,#0003
0003
1250 // 001B: LAD  GR5,#0004
0004
1260 // 001D: LAD  GR6,#0005
0005
@0050
1100 // 0050: ST   GR0,#FF01
FF01
`;

const gr = (g1: number, g2 = 0) => [0, g1, g2, 0, 0, 0, 0, 0];

describe("最新のステップの前のレジスタの値（frontend.md 3.8 節）", () => {
  it("リセットの直後と、最初のステップの後は、比べる行がないので undefined", () => {
    sim.open("stc.hex", STC);
    expect(sim.getRegistersBeforeLatest()).toBeUndefined();
    sim.step();
    expect(sim.getRegistersBeforeLatest()).toBeUndefined();
  });

  it("ステップごとに、その命令を実行する直前の値になる（制御レジスタ）", () => {
    sim.open("stc.hex", STC);
    sim.step(); // LAD
    sim.step(); // STC GR1,KSP
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: gr(0xd000), sp: 0xe000, fr: 0, vtb: 0, ksp: 0, dsp: 0 });
    expect(sim.machine.getKSP()).toBe(0xd000);
    sim.step(); // LAD
    expect(sim.getRegistersBeforeLatest()).toMatchObject({ gr: gr(0xd000), vtb: 0, ksp: 0xd000, dsp: 0 });
    sim.step(); // STC GR1,VTB
    expect(sim.getRegistersBeforeLatest()).toMatchObject({ gr: gr(0x0105), vtb: 0, ksp: 0xd000, dsp: 0 });
    expect(sim.machine.getVTB()).toBe(0x0100);
  });

  it("完了型（SVC）は命令の行とトラップの行で 1 つのステップ。前の値は SVC を実行する前（進入の後と比べる）", () => {
    sim.open("snap.hex", SNAP);
    sim.step(); // LAD GR1,#0005
    sim.step(); // SVC と、トラップ 4 への進入
    expect(
      traceLines()
        .slice(-2)
        .map((line) => line.slice(0, 7)),
    ).toEqual(["#2 PR=0", "TRAP V="]);
    expect(sim.machine.getSP()).toBe(0xdffc);
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: gr(5), sp: 0xe000, fr: 0, vtb: 0, ksp: 0, dsp: 0 });
  });

  it("リセットの直後に SVC を 1 ステップ実行しただけなら、1 つのステップなので undefined", () => {
    sim.open("svc.hex", SVC);
    sim.step();
    expect(traceLines()).toHaveLength(2);
    expect(sim.getRegistersBeforeLatest()).toBeUndefined();
  });

  it("実行（run）で SVC の直後に止めても、SVC を実行する前の値", () => {
    sim.open("snap.hex", SNAP);
    sim.toggleBreakpoint(0x0040);
    startRun("max");
    advance(16);
    expect(sim.getControlState()).toBe("breakpoint");
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: gr(5), sp: 0xe000, fr: 0, vtb: 0, ksp: 0, dsp: 0 });
  });

  it("割り込みへの進入は、それだけで 1 つのステップ。前の値は進入の直前（前の命令を実行した後）の値", () => {
    sim.open("intr.hex", INTR);
    for (let i = 0; i < 12 && !(traceLines().at(-1) ?? "").startsWith("TRAP V=08 "); i++) {
      sim.step();
    }
    const lines = traceLines();
    expect(lines.at(-1)).toMatch(/^TRAP V=08 /);
    // 命令の行の後に出た（HLT で待っていたのではない）
    expect(lines.at(-2)).toMatch(/^#\d+ PR=001[0-9A-F] IW=12[0-9A-F]0,/);
    expect(sim.machine.getSP()).toBe(0xdffc);
    const current = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => sim.machine.getGR(i));
    // EI で IF（FR の 0x08）が 1。進入で IF は 0 になり、SP は E000 から 4 ワード積む
    expect(sim.machine.getFR()).toBe(0);
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: current, sp: 0xe000, fr: 0x08, vtb: 0, ksp: 0, dsp: 0 });
  });

  it("割り込みの要求を出した命令のステップでは、まだ進入しておらず、前の値はその命令の前", () => {
    sim.open("intr.hex", INTR);
    let before: string[] = [];
    for (let i = 0; i < 12 && !(traceLines().at(-1) ?? "").startsWith("TRAP V=08 "); i++) {
      before = traceLines();
      sim.step();
    }
    // 進入の 1 つ前のステップに戻って確かめる: 最後が命令の行で、SP は進入前のまま
    sim.open("intr.hex", INTR);
    for (let i = 0; i < before.length; i++) {
      sim.step();
    }
    expect(traceLines()).toEqual(before);
    expect(before.at(-1)).toMatch(/^#\d+ /);
    expect(sim.machine.getSP()).toBe(0xe000);
    const g = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => sim.machine.getGR(i));
    const changed = g.findIndex((v, i) => v !== (sim.getRegistersBeforeLatest()?.gr[i] ?? v));
    // 最後の命令は LAD GRn,…。その GR だけが前の値と違う
    expect(changed).toBeGreaterThan(0);
    expect(sim.getRegistersBeforeLatest()).toMatchObject({ sp: 0xe000, fr: 0x08 });
  });

  it("実行（run）で割り込みのハンドラの頭で止めても、前の値は進入の直前の値", () => {
    sim.open("intr.hex", INTR);
    sim.toggleBreakpoint(0x0050);
    startRun("max");
    advance(16);
    expect(sim.getControlState()).toBe("breakpoint");
    expect(traceLines().at(-1)).toMatch(/^TRAP V=08 /);
    expect(sim.getRegistersBeforeLatest()).toMatchObject({ sp: 0xe000, fr: 0x08 });
  });

  it("トラップの後の命令では、トラップの後の値（GR もトラップの直前から持ち越す）", () => {
    sim.open("snap.hex", SNAP);
    sim.step();
    sim.step();
    sim.step(); // LAD GR2,#0007
    expect(sim.machine.getGR(2)).toBe(7);
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: gr(5), sp: 0xdffc, fr: 0, vtb: 0, ksp: 0, dsp: 0 });
  });

  it("不正命令（トラップの行だけ）が 1 ステップでも、その直前の値", () => {
    sim.open("illegal.hex", ILLEGAL);
    sim.step(); // トラップ 0 への進入。行は 1 つ
    expect(sim.getRegistersBeforeLatest()).toBeUndefined();
    sim.step(); // LAD GR0,#0007
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: [0, 0, 0, 0, 0, 0, 0, 0], sp: 0xdffc, fr: 0, vtb: 0, ksp: 0, dsp: 0 });
  });

  it("停止の行は飛ばす", () => {
    sim.open("snap.hex", SNAP);
    for (let i = 0; i < 4; i++) {
      sim.step();
    }
    expect(sim.machine.isHalted()).toBe(true);
    expect(traceLines().at(-1)).toBe("HALT POWEROFF");
    // 最新の命令の行は ST の行。その直前（LAD GR2 の後）の値
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: gr(5, 7), sp: 0xdffc, fr: 0, vtb: 0, ksp: 0, dsp: 0 });
  });

  it("実行（run）で 1 フレームに何命令も進んでも、最後の 1 命令の直前の値", () => {
    sim.open("snap.hex", SNAP);
    startRun("max");
    advance(16);
    expect(sim.machine.isHalted()).toBe(true);
    expect(sim.getRegistersBeforeLatest()).toEqual({ gr: gr(5, 7), sp: 0xdffc, fr: 0, vtb: 0, ksp: 0, dsp: 0 });
  });

  it("実行（run）の途中で一時停止しても、最後の 1 命令の直前の値", () => {
    sim.open("counter.hex", COUNTER);
    startRun("1000");
    advance(5);
    sim.pause();
    const count = sim.machine.getInstructionCount();
    expect(count).toBeGreaterThan(2);
    // COUNTER は LAD GR1,1,GR1 と JUMP を交互に実行する。最後が LAD なら直前の GR1 は 1 小さく、JUMP なら同じ
    const g1 = sim.machine.getGR(1);
    const lastIsLad = sim.machine.getPR() === 0x0012;
    expect(sim.getRegistersBeforeLatest()?.gr[1]).toBe(lastIsLad ? g1 - 1 : g1);
  });

  it("リセットで控えを消す。次の最初のステップの後も undefined", () => {
    sim.open("snap.hex", SNAP);
    sim.step();
    sim.step();
    sim.reset();
    expect(sim.getRegistersBeforeLatest()).toBeUndefined();
    sim.step();
    expect(sim.getRegistersBeforeLatest()).toBeUndefined();
  });

  it("別のイメージを開いても控えを消す", () => {
    sim.open("snap.hex", SNAP);
    sim.step();
    sim.step();
    sim.open("stc.hex", STC);
    expect(sim.getRegistersBeforeLatest()).toBeUndefined();
  });
});

// ---- 段階 3: 割り込み（CPU 仕様 2.7 節、5.4 節）と、待っている間のブレークポイント（frontend.md 3.5 節） ----

/**
 * タイマーに 5 を書き、EI と HLT で待つ。EI と HLT の完了で 5 → 3 になり、待っている間の 3 ステップ目で 0 になって、
 * そのステップで割り込み 8 へ進入する。ハンドラ（#0050）は IRET だけで、HLT の次（#0016）へ戻る。
 */
const WAIT = `
@0008
0050 // 0008: ベクタ 8（タイマー）
@0010
1210 // 0010: LAD  GR1,#0005
0005
1110 // 0012: ST   GR1,#FF00
FF00
A100 // 0014: EI
A300 // 0015: HLT
1220 // 0016: LAD  GR2,#0001
0001
1100 // 0018: ST   GR0,#FF01
FF01
@0050
A000 // 0050: IRET
`;

describe("段階 3: HLT で待っている間のブレークポイント（frontend.md 3.5 節）", () => {
  it("待っている間は、PR（HLT の次の番地）にブレークポイントがあっても止めない。割り込みから戻って、その命令の前で止める", () => {
    sim.open("wait.hex", WAIT);
    sim.toggleBreakpoint(0x0016);
    startRun("max");
    advance(16);
    expect(sim.getControlState()).toBe("breakpoint");
    expect(sim.machine.isWaiting()).toBe(false);
    expect(sim.machine.getPR()).toBe(0x0016);
    expect(traceLines().some((line) => line.startsWith("TRAP V=08 "))).toBe(true);
    // HLT、IRET の後で、LAD はまだ実行していない
    expect(sim.machine.getInstructionCount()).toBe(5);
  });

  it("ブレークポイントがなければ、待っている間も進み、電源オフまで動く", () => {
    sim.open("wait.hex", WAIT);
    startRun("max");
    advance(16);
    expect(sim.machine.getHaltReason()).toBe(1);
    expect(sim.machine.getGR(2)).toBe(1);
  });

  it("ステップは、待っている間の 1 ステップを進める", () => {
    sim.open("wait.hex", WAIT);
    for (let i = 0; i < 4; i++) {
      sim.step(); // LAD、ST、EI、HLT
    }
    expect(sim.machine.isWaiting()).toBe(true);
    const lines = sim.getTrace().length;
    sim.step(); // 待っている間（3 → 2）。行は出ない
    expect(sim.machine.isWaiting()).toBe(true);
    expect(sim.getTrace().length).toBe(lines);
    sim.step(); // 2 → 1
    sim.step(); // 1 → 0。要求が出るが、進入は次のステップの頭（simulator.md 3.5 節）
    expect(sim.machine.isWaiting()).toBe(true);
    expect(sim.getTrace().length).toBe(lines);
    sim.step(); // 割り込みへ進入する
    expect(sim.machine.isWaiting()).toBe(false);
    expect(sim.machine.getPR()).toBe(0x0050);
    expect(traceLines().at(-1)).toMatch(/^TRAP V=08 /);
  });
});
