import { InstructionCount } from "#/components/header/InstructionCount";
import { ScreenTabs } from "#/components/header/ScreenTabs";
import { SourceFileField } from "#/components/header/SourceFileField";
import { type Status, StatusPill } from "#/components/header/StatusPill";
import { Toolbar } from "#/components/header/Toolbar";
import type { EditorActions } from "#/editor/EditorController";
import { useEditor } from "#/hooks/useEditor";
import { useSim } from "#/hooks/useSim";
import type { AppMode } from "#/model";
import type { SimView } from "#/sim/SimController";

// 画面の上のヘッダー。どちらの画面でも、左に名前と画面の切り替えを置く。
// 実行の画面（画面のデザインの段階 3 のヘッダー）: 真ん中に実行の操作、右に状態表示と実行した命令の数。
//   ファイルの欄はイメージのパネルに置く（docs/design/frontend.md 4.5 節）。
//   1 行に収まらない幅（xl 未満）では、実行の操作を 2 行目に回す（デザインの「ヘッダーの幅」）。
//   表示するものは SimContext の SimView から読み、操作は SimActions に渡す。中の部品（Toolbar など）は props で受け取る。
//   どのボタンを押せるかは docs/design/frontend.md 3.3 節に合わせる。
// エディタの画面（画面のデザインの段階 4a のヘッダー）: 真ん中にソースのファイルの欄。
//   実行の画面に合わせて真ん中に置く。アセンブルは自動で行うので、アセンブルの操作は置かない（docs/design/frontend.md 5.2 節）。
//   xl 未満では、ファイルの欄を 2 行目に回す。
//   表示するものは EditorContext の EditorView から読み、操作は EditorActions に渡す。

export type HeaderProps = {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
};

/** ヘッダーの状態表示。コアの停止、割り込み待ち、制御の状態の順に見る（docs/design/frontend.md 4.1 節）。 */
function statusOf(view: SimView): Status {
  const { machine } = view;
  switch (machine.getHaltReason()) {
    case 1:
      return { kind: "powerOff", exitCode: machine.getExitCode() };
    case 2:
      return { kind: "deadlock" };
    default:
      return machine.isWaiting() ? { kind: "waiting" } : { kind: view.getControlState() };
  }
}

export function Header({ mode, onModeChange }: HeaderProps) {
  return (
    // スクロールしても画面の上に残す。パネルの中の上に残る見出し（z-10）より前に出す
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
      {/* 名前と画面の切り替えは、モードを変えても作り直さない（押したタブのフォーカスを残すため）。 */}
      {/* xl 以上では、左右を同じ幅の列にした 3 列の格子にして、実行の操作（エディタの画面ではソースのファイルの欄）を画面の真ん中に置く */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3 xl:grid xl:grid-cols-[1fr_auto_1fr]">
        <div className="flex shrink-0 items-center gap-5 self-stretch whitespace-nowrap">
          {/* 名前だけを出す（「シミュレータ」はタブの題に任せる）。右の縦線で画面の切り替えと区切る */}
          <span className="font-mono text-lg font-semibold tracking-wide">COMET II/X</span>
          <span aria-hidden="true" className="w-px self-stretch bg-gray-200" />
          <ScreenTabs mode={mode} onChange={onModeChange} />
        </div>
        {mode === "run" ? <RunControls /> : <EditorControls />}
      </div>
    </header>
  );
}

/** エディタの画面: ソースのファイルの欄。 */
function EditorControls() {
  const { view, actions } = useEditor();
  return (
    // xl 未満では 2 行目に回す
    <div className="flex basis-full flex-wrap items-center gap-x-5 gap-y-3 xl:basis-auto">
      <SourceFileField
        fileName={view.getFileName()}
        dirty={view.isDirty()}
        onNew={() => actions.newFile()}
        onOpen={(file) => openSourceFile(file, actions)}
        onSave={() => actions.save()}
        accept=".cas"
      />
    </div>
  );
}

/** 選んだファイルを読み、エディタのソースにする。読めなかったら alert で知らせる。 */
function openSourceFile(file: File, actions: EditorActions) {
  file.text().then(
    (text) => actions.open(file.name, text),
    (e: unknown) => {
      console.error(e);
      alert(`${file.name} を読み込めませんでした。`);
    },
  );
}

/** 実行の画面: 実行の操作と、状態表示と実行した命令の数。 */
function RunControls() {
  const { view, actions } = useSim();
  const halted = view.machine.isHalted();
  const running = view.getControlState() === "running";
  return (
    <>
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
    </>
  );
}
