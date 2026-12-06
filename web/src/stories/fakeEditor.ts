// story から使う作り物の EditorView と EditorActions（docs/design/basic/frontend.md 3.3 節、detail/frontend.md 5.2 節）。
// 決まった状態を描くためのもの。操作は記録するだけで、状態は変えない。本筋のコードからは import しない。

import { fn } from "storybook/test";
import type { Casl2xResult } from "#/core/index";
import { UNTITLED_FILE_NAME } from "#/editor/EditorController";
import type { Editor } from "#/hooks/useEditor";

/** 作り物の EditorView に入れる状態。省略したものは開いた直後の値。 */
export type FakeEditorState = {
  fileName?: string;
  source?: string;
  dirty?: boolean;
  /** アセンブルの結果。省略すると、空のソースをアセンブルしたときのような、行のないエラー 1 件。 */
  build?: Casl2xResult;
  /** 書き換えた後、まだアセンブルし直していないとき true。 */
  buildStale?: boolean;
};

/** 空のソースをアセンブルしたときのような結果（作り物。文はアセンブラのものとは限らない）。 */
const EMPTY_BUILD: Casl2xResult = {
  image: null,
  labels: [],
  lines: [],
  errors: [{ file: UNTITLED_FILE_NAME, line: 0, column: 0, message: "START がありません" }],
};

export function fakeEditor(state: FakeEditorState = {}): Editor {
  return {
    view: {
      subscribe: () => () => {},
      getVersion: () => 0,
      getFileName: () => state.fileName ?? UNTITLED_FILE_NAME,
      getSource: () => state.source ?? "",
      isDirty: () => state.dirty ?? false,
      getBuild: () => state.build ?? EMPTY_BUILD,
      isBuildStale: () => state.buildStale ?? false,
    },
    actions: {
      newFile: fn(),
      open: fn(),
      save: fn(),
      setSource: fn(),
      downloadImage: fn(),
      rename: fn(),
    },
  };
}
