import { useEffect, useMemo, useState } from "react";
import { Header } from "./components/header/Header";
import { type FocusedRegister, RegisterPanel } from "./components/RegisterPanel";
import type { Status } from "./components/header/StatusPill";
import { type Sim, SimContext, useSim } from "./hooks/useSim";
import { SimController, type SimView } from "./sim/SimController";

// 画面の土台。SimController を 1 つ作り、SimView と SimActions として Context で配る（docs/design/frontend.md 4.3 節）。
export function App() {
  const [controller] = useState(() => new SimController(alertRunError));
  // StrictMode はマウント、アンマウント、マウントを続けて行うので、マウントのたびに動かせる状態に戻す
  useEffect(() => {
    controller.activate();
    return () => controller.dispose();
  }, [controller]);
  const sim = useMemo<Sim>(() => ({ view: controller, actions: controller }), [controller]);
  return (
    <SimContext value={sim}>
      <Screen />
    </SimContext>
  );
}

// 実行中の想定外の例外（docs/design/frontend.md 3.2 節）。内容を console.error と alert で知らせるだけにする。
function alertRunError(e: unknown) {
  console.error(e);
  const message = e instanceof Error ? e.message : String(e);
  alert(`実行中に想定外の誤りが起きたので、一時停止しました。\n\n${message}`);
}

// 画面の中身。SimContext から読む（story では作り物の SimView を入れる）。
// パネルは docs/design/frontend.md 4.2 節の components/ に足していく。
export function Screen() {
  // フォーカスしているレジスタ。レジスタのパネルとメモリのパネル（PR へ、SP へ）で分け合う
  const [focused] = useState<FocusedRegister | undefined>(undefined);
  return (
    <div className="min-h-screen">
      <SimHeader />
      <main className="mx-auto flex max-w-360 flex-col gap-4 p-5">
        {/* パネルの並び。幅が足りなければ折り返す */}
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 grow basis-70">
            <RegisterPanel focused={focused} />
          </div>
        </div>
      </main>
    </div>
  );
}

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

// Header を SimView と SimActions につなぐ（docs/design/frontend.md 4.2 節の「Header の外側でつなぐ」）。
function SimHeader() {
  const { view, actions } = useSim();
  const halted = view.machine.isHalted();
  const running = view.getControlState() === "running";
  const loadError = view.getLoadError();
  return (
    <Header
      fileName={loadError?.fileName ?? view.getFileName()}
      fileInvalid={loadError !== undefined}
      onSelectFile={(file) => {
        file.text().then(
          (text) => actions.open(file.name, text),
          (e: unknown) => console.error(e),
        );
      }}
      status={statusOf(view)}
      executed={view.machine.getInstructionCount()}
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
  );
}
