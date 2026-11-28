import { useSim } from "../../hooks/useSim";
import type { SimView } from "../../sim/SimController";
import { FileInput } from "../common/FileInput";
import { InstructionCount } from "./InstructionCount";
import { type Status, StatusPill } from "./StatusPill";
import { Toolbar } from "./Toolbar";

// 画面の上のヘッダー（画面のデザインの段階 1 のヘッダー）。
// 左から、名前、ファイルの欄、実行の操作。右に状態表示と実行した命令の数。
// 1 行に収まらない幅（wide 未満）では、実行の操作を 2 行目に回す（デザインの「ヘッダーの幅」）。
// 表示するものは SimContext の SimView から読み、操作は SimActions に渡す。中の部品（Toolbar など）は props で受け取る。
// どのボタンを押せるかは docs/design/frontend.md 3.3 節に合わせる。

/** ヘッダーの状態表示。コアの停止を、制御の状態より先に見る。 */
function statusOf(view: SimView): Status {
  switch (view.machine.getHaltReason()) {
    case 1:
      return { kind: "powerOff", exitCode: view.machine.getExitCode() };
    case 2:
      return { kind: "illegal" };
    default:
      return { kind: view.getControlState() };
  }
}

export function Header() {
  const { view, actions } = useSim();
  const halted = view.machine.isHalted();
  const running = view.getControlState() === "running";
  const loadError = view.getLoadError();
  return (
    // スクロールしても画面の上に残す。パネルの中の上に残る見出し（z-10）より前に出す
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3">
        {/* 名前だけを出す（「シミュレータ」はタブの題に任せる）。右の縦線でファイルの欄と区切る */}
        <div className="flex items-center gap-5 self-stretch">
          <span className="font-mono text-lg font-semibold tracking-wide">COMET II/X</span>
          <span aria-hidden="true" className="w-px self-stretch bg-gray-200" />
        </div>
        <FileInput
          fileName={loadError?.fileName ?? view.getFileName()}
          invalid={loadError !== undefined}
          onSelect={(file) => {
            file.text().then(
              (text) => actions.open(file.name, text),
              (e: unknown) => console.error(e),
            );
          }}
        />
        {/* wide 未満では 2 行目に回す（右の状態表示を 1 行目に残すため、並びの最後にする） */}
        <div className="order-last basis-full wide:order-none wide:basis-auto">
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
