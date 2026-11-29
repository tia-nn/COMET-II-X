import { useSim } from "../../hooks/useSim";
import type { SimView } from "../../sim/SimController";
import { InstructionCount } from "./InstructionCount";
import { type Status, StatusPill } from "./StatusPill";
import { Toolbar } from "./Toolbar";

// 画面の上のヘッダー（画面のデザインの段階 3 のヘッダー）。
// 左に名前、真ん中に実行の操作、右に状態表示と実行した命令の数。ファイルの欄はイメージのパネルに置く（docs/design/frontend.md 1.4 節）。
// 1 行に収まらない幅（xl 未満）では、実行の操作を 2 行目に回す（デザインの「ヘッダーの幅」）。
// 表示するものは SimContext の SimView から読み、操作は SimActions に渡す。中の部品（Toolbar など）は props で受け取る。
// どのボタンを押せるかは docs/design/frontend.md 3.3 節に合わせる。

/** ヘッダーの状態表示。コアの停止を、制御の状態より先に見る。 */
function statusOf(view: SimView): Status {
  switch (view.machine.getHaltReason()) {
    case 1:
      return { kind: "powerOff", exitCode: view.machine.getExitCode() };
    default:
      return { kind: view.getControlState() };
  }
}

export function Header() {
  const { view, actions } = useSim();
  const halted = view.machine.isHalted();
  const running = view.getControlState() === "running";
  return (
    // スクロールしても画面の上に残す。パネルの中の上に残る見出し（z-10）より前に出す
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
      {/* xl 以上では、左右を同じ幅の列にした 3 列の格子にして、実行の操作を画面の真ん中に置く */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3 xl:grid xl:grid-cols-[1fr_auto_1fr]">
        {/* 名前だけを出す（「シミュレータ」はタブの題に任せる）。右の縦線で実行の操作と区切る */}
        <div className="flex items-center gap-5 self-stretch">
          <span className="font-mono text-lg font-semibold tracking-wide">COMET II/X</span>
          <span aria-hidden="true" className="w-px self-stretch bg-gray-200" />
        </div>
        {/* xl 未満では 2 行目に回す（右の状態表示を 1 行目に残すため、並びの最後にする） */}
        <div className="order-last basis-full xl:order-none xl:basis-auto">
          <Toolbar
            speed={view.getSpeed()}
            onSpeedChange={(speed) => actions.setSpeed(speed)}
            onReset={() => actions.reset()}
            onStep={() => actions.step()}
            onRun={() => actions.run()}
            onPause={() => actions.pause()}
            stepDisabled={halted}
            runDisabled={halted || running}
            pauseDisabled={!running}
          />
        </div>
        <div className="ml-auto flex items-center gap-4">
          <StatusPill status={statusOf(view)} />
          <InstructionCount count={view.machine.getInstructionCount()} />
        </div>
      </div>
    </header>
  );
}
