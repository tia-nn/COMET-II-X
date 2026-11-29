import { useEffect, useMemo, useState } from "react";
import { Header } from "./components/header/Header";
import type { AppMode } from "./components/header/ScreenTabs";
import { ImagePanel } from "./components/image/ImagePanel";
import { MemoryPanel } from "./components/memory/MemoryPanel";
import { type FocusedRegister, RegisterPanel } from "./components/register/RegisterPanel";
import { TracePanel } from "./components/trace/TracePanel";
import { confirmDiscardInBrowser, downloadInBrowser, EditorController } from "./editor/EditorController";
import { type Editor, EditorContext } from "./hooks/useEditor";
import { type Sim, SimContext } from "./hooks/useSim";
import { SimController } from "./sim/SimController";

// 画面の土台。SimController を 1 つ作り、SimView と SimActions として Context で配る（docs/design/frontend.md 2.3 節）。
// エディタのソースも同じく、EditorController を 1 つ作って EditorView と EditorActions として配る（5.3 節）。
export function App() {
  const [controller] = useState(() => new SimController(alertRunError));
  // StrictMode はマウント、アンマウント、マウントを続けて行うので、マウントのたびに動かせる状態に戻す
  useEffect(() => {
    controller.activate();
    return () => controller.dispose();
  }, [controller]);
  const sim = useMemo<Sim>(() => ({ view: controller, actions: controller }), [controller]);
  const [editorController] = useState(() => new EditorController({ confirmDiscard: confirmDiscardInBrowser, download: downloadInBrowser }));
  const editor = useMemo<Editor>(() => ({ view: editorController, actions: editorController }), [editorController]);
  // 実行モードとエディタモードのどちらの画面を出すか。開いたときは実行モード
  const [mode, setMode] = useState<AppMode>("run");
  return (
    <SimContext value={sim}>
      <EditorContext value={editor}>
        <Screen mode={mode} onModeChange={setMode} />
      </EditorContext>
    </SimContext>
  );
}

// 実行中の想定外の例外（docs/design/frontend.md 3.2 節）。内容を console.error と alert で知らせるだけにする。
function alertRunError(e: unknown) {
  console.error(e);
  const message = e instanceof Error ? e.message : String(e);
  alert(`実行中に想定外の誤りが起きたので、一時停止しました。\n\n${message}`);
}

export type { AppMode };

type ScreenProps = {
  mode: AppMode;
  /** モードを切り替える。ヘッダーの画面の切り替えに渡す */
  onModeChange: (mode: AppMode) => void;
};

// 画面の中身。SimContext と EditorContext から読む（story では作り物を入れる）。
// パネルは docs/design/frontend.md 2.2 節の components/ に足していく。
export function Screen({ mode, onModeChange }: ScreenProps) {
  // フォーカスしているレジスタ。レジスタのパネルとメモリのパネル（PR へ、SP へ）で分け合う
  const [focused, setFocused] = useState<FocusedRegister | undefined>(undefined);
  // エディタの画面はまだない
  if (mode === "editor") {
    return (
      <div className="min-h-screen">
        <Header mode={mode} onModeChange={onModeChange} />
      </div>
    );
  }
  return (
    <div className="min-h-screen">
      <Header mode={mode} onModeChange={onModeChange} />
      <main className="mx-auto flex max-w-360 flex-col gap-4 p-5">
        {/* パネルの並び。幅が足りなければ折り返す */}
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 grow basis-70">
            <RegisterPanel focused={focused} />
          </div>
          <div className="min-w-0 grow-3 basis-140">
            <MemoryPanel focused={focused} onFocusChange={setFocused} />
          </div>
          <div className="min-w-0 grow-2 basis-100">
            <ImagePanel />
          </div>
        </div>
        <TracePanel />
      </main>
    </div>
  );
}
