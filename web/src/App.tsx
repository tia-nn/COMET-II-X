import { useEffect, useMemo, useState } from "react";
import { Screen } from "#/components/Screen";
import { alertInBrowser, confirmInBrowser, downloadInBrowser, EditorController, loadSavedInBrowser, storeSavedInBrowser } from "#/editor/EditorController";
import { type Editor, EditorContext } from "#/hooks/useEditor";
import { type Sim, SimContext } from "#/hooks/useSim";
import { SimController } from "#/sim/SimController";

// 画面の土台。SimController を 1 つ作り、SimView と SimActions として Context で配る（docs/design/detail/frontend.md 2.3 節）。
// エディタのプロジェクトも同じく、EditorController を 1 つ作って EditorView と EditorActions として配る（5.3 節）。
export function App() {
  const [simController] = useState(() => new SimController());
  // StrictMode はマウント、アンマウント、マウントを続けて行うので、マウントのたびに動かせる状態に戻す
  useEffect(() => {
    simController.activate();
    return () => simController.dispose();
  }, [simController]);
  // 実行中の想定外の例外を知らせるのは画面の役目
  useEffect(() => simController.onRunError(alertRunError), [simController]);
  const sim = useMemo<Sim>(() => ({ view: simController, actions: simController }), [simController]);

  const [editorController] = useState(
    () =>
      new EditorController({
        confirm: confirmInBrowser,
        alert: alertInBrowser,
        download: downloadInBrowser,
        loadSaved: loadSavedInBrowser,
        storeSaved: storeSavedInBrowser,
      }),
  );
  // 待っている自動のアセンブルを、アンマウントでやめる
  useEffect(() => () => editorController.dispose(), [editorController]);
  const editor = useMemo<Editor>(() => ({ view: editorController, actions: editorController }), [editorController]);

  return (
    <SimContext value={sim}>
      <EditorContext value={editor}>
        <Screen />
      </EditorContext>
    </SimContext>
  );
}

// 実行中の想定外の例外。SimController がループを止めて一時停止中にした後に呼ばれる。内容を console.error と alert で知らせるだけにする。
function alertRunError(e: unknown) {
  console.error(e);
  const message = e instanceof Error ? e.message : String(e);
  alert(`実行中に想定外の誤りが起きたので、一時停止しました。\n\n${message}`);
}
