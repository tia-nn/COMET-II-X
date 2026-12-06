// エディタのソースと React とのつなぎ（docs/design/basic/frontend.md 3.3 節、detail/frontend.md 2.3 節）。useSim と同じ形。
// EditorView と EditorActions を Context で配り、版の番号を useSyncExternalStore で購読させる。

import { createContext, useContext, useSyncExternalStore } from "react";
import type { EditorActions, EditorView } from "#/editor/EditorController";

export type Editor = { view: EditorView; actions: EditorActions };

/** App で EditorController を 1 つ作って入れる。story では作り物を入れる。 */
export const EditorContext = createContext<Editor | null>(null);

/** EditorView と EditorActions を返す。状態が変わる（版が上がる）たびに描き直される。 */
export function useEditor(): Editor {
  const editor = useContext(EditorContext);
  if (editor === null) {
    throw new Error("useEditor は EditorContext の中で使う");
  }
  useSyncExternalStore(editor.view.subscribe, editor.view.getVersion);
  return editor;
}
