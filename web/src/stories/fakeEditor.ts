// story から使う作り物の EditorView と EditorActions（docs/design/frontend.md 1.5 節、4.8 節）。
// 決まった状態を描くためのもの。操作は記録するだけで、状態は変えない。本筋のコードからは import しない。

import { fn } from "storybook/test";
import { UNTITLED_FILE_NAME } from "../editor/EditorController";
import type { Editor } from "../hooks/useEditor";

/** 作り物の EditorView に入れる状態。省略したものは開いた直後の値。 */
export type FakeEditorState = {
  fileName?: string;
  source?: string;
  dirty?: boolean;
};

export function fakeEditor(state: FakeEditorState = {}): Editor {
  return {
    view: {
      subscribe: () => () => {},
      getVersion: () => 0,
      getFileName: () => state.fileName ?? UNTITLED_FILE_NAME,
      getSource: () => state.source ?? "",
      isDirty: () => state.dirty ?? false,
    },
    actions: {
      newFile: fn(),
      open: fn(),
      save: fn(),
      setSource: fn(),
    },
  };
}
