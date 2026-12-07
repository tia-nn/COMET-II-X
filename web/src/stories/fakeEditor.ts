// story から使う作り物の EditorView と EditorActions（docs/design/basic/frontend.md 3.3 節、detail/frontend.md 5.2 節）。
// 決まった状態を描くためのもの。操作は記録するだけで、状態は変えない。本筋のコードからは import しない。

import { fn } from "storybook/test";
import type { Casl2xError, Casl2xResult } from "#/core/index";
import { UNTITLED_FILE_NAME, UNTITLED_PROJECT_NAME } from "#/editor/EditorController";
import { treeOrder } from "#/editor/projectPath";
import type { Editor } from "#/hooks/useEditor";

/** 作り物の EditorView に入れる状態。省略したものは開いた直後の値。 */
export type FakeEditorState = {
  /** プロジェクトの名前。省略すると、fileName から拡張子を落としたもの（なければ untitled）。 */
  projectName?: string;
  /** ファイル 1 つのプロジェクトの略記。files を省略したとき、このパスと source のファイル 1 つにする。 */
  fileName?: string;
  source?: string;
  /** パスと中身。省略すると、fileName と source のファイル 1 つ（どちらもなければ空の untitled.cas）。 */
  files?: Record<string, string>;
  /** 空のフォルダ。ファイルを入れたフォルダは files から作る。 */
  folders?: string[];
  /** リンクの順。省略すると files のすべてをツリーの並びで。 */
  link?: string[];
  /** 選んでいるファイル。省略するとリンクの順の最初（なければツリーの最初）。 */
  selected?: string;
  dirty?: boolean;
  /** アセンブルの結果。省略すると、空のソースをアセンブルしたときのような、行のないエラー 1 件。 */
  build?: Casl2xResult;
  unlinkedErrors?: Casl2xError[];
  /** 書き換えた後、まだアセンブルし直していないとき true。 */
  buildStale?: boolean;
};

/** 空のソースをアセンブルしたときのような結果（作り物。文はアセンブラのものとは限らない）。 */
const EMPTY_BUILD: Casl2xResult = {
  image: null,
  programs: [],
  labels: [],
  lines: [],
  errors: [{ file: UNTITLED_FILE_NAME, line: 0, column: 0, message: "START がありません", stage: "link" }],
};

export function fakeEditor(state: FakeEditorState = {}): Editor {
  const fileName = state.fileName ?? UNTITLED_FILE_NAME;
  const files = state.files ?? { [fileName]: state.source ?? "" };
  const projectName = state.projectName ?? (state.fileName === undefined ? UNTITLED_PROJECT_NAME : fileName.replace(/\.[^./]*$/, ""));
  const paths = treeOrder(Object.keys(files));
  const link = state.link ?? paths;
  const folders = new Set(state.folders ?? []);
  for (const p of paths) {
    const parts = p.split("/");
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join("/"));
  }
  const selected = state.selected ?? link[0] ?? paths[0];
  return {
    view: {
      subscribe: () => () => {},
      getVersion: () => 0,
      getProjectName: () => projectName,
      getFiles: () => paths,
      getFolders: () => [...folders],
      getLinkOrder: () => link,
      getSelected: () => selected,
      getSource: (path) => files[path] ?? "",
      isDirty: () => state.dirty ?? false,
      getBuild: () => state.build ?? EMPTY_BUILD,
      getUnlinkedErrors: () => state.unlinkedErrors ?? [],
      isBuildStale: () => state.buildStale ?? false,
    },
    actions: {
      newProject: fn(),
      openProject: fn(),
      saveProject: fn(),
      renameProject: fn(),
      select: fn(),
      setSource: fn(),
      newFile: fn(() => UNTITLED_FILE_NAME),
      newFolder: fn(() => "folder"),
      addFiles: fn(),
      rename: fn(),
      remove: fn(),
      moveUp: fn(),
      moveDown: fn(),
      unlink: fn(),
      link: fn(),
      downloadImage: fn(),
    },
  };
}
