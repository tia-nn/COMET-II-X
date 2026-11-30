import { useEffect, useMemo, useState } from "react";
import type { AppMode } from "#/components/header/ScreenTabs";
import { confirmDiscardInBrowser, downloadInBrowser, EditorController } from "#/editor/EditorController";
import { type Editor, EditorContext } from "#/hooks/useEditor";
import { type Sim, SimContext } from "#/hooks/useSim";
import { SimController } from "#/sim/SimController";
import { Screen } from "#/components/Screen";

// 画面の土台。SimController を 1 つ作り、SimView と SimActions として Context で配る（docs/design/frontend.md 2.3 節）。
// エディタのソースも同じく、EditorController を 1 つ作って EditorView と EditorActions として配る（5.3 節）。
export function App() {
  const [simController] = useState(() => new SimController(alertRunError));
  // StrictMode はマウント、アンマウント、マウントを続けて行うので、マウントのたびに動かせる状態に戻す
  useEffect(() => {
    simController.activate();
    return () => simController.dispose();
  }, [simController]);
  const sim = useMemo<Sim>(() => ({ view: simController, actions: simController }), [simController]);

  const [editorController] = useState(() => new EditorController({ confirmDiscard: confirmDiscardInBrowser, download: downloadInBrowser }));
  // 待っている自動のアセンブルを、アンマウントでやめる
  useEffect(() => () => editorController.dispose(), [editorController]);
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
