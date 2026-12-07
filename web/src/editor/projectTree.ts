// ファイルのツリーの行（docs/design/basic/frontend.md 3.10 節、detail/frontend.md 4.2 節）。
// React を知らない関数にして、Node.js でテストする。
// - 並びは、フォルダごとに、フォルダを先に、ファイルを後に、それぞれ名前の順（UTF-16 の符号の順）。
// - 閉じたフォルダの中の行は出さない。

import { ancestorsOf, baseName, parentOf } from "#/editor/projectPath";

/** ツリーの 1 行。 */
export type TreeRow =
  | { kind: "folder"; path: string; name: string; depth: number; expanded: boolean }
  | { kind: "file"; path: string; name: string; depth: number };

/** 名前の比べ方（UTF-16 の符号の順）。 */
function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * ツリーの行を、上から並べる。
 * @param files ファイルのパス
 * @param folders フォルダのパス。ファイルを入れたフォルダが抜けていても、ファイルのパスから足す
 * @param closed 閉じているフォルダのパス
 */
export function treeRows(files: readonly string[], folders: readonly string[], closed: ReadonlySet<string>): TreeRow[] {
  const folderSet = new Set(folders);
  for (const f of [...folders, ...files]) for (const a of ancestorsOf(f)) folderSet.add(a);

  // フォルダ（頭は ""）ごとの、中のフォルダとファイル
  const childFolders = new Map<string, string[]>();
  const childFiles = new Map<string, string[]>();
  for (const f of folderSet) {
    const parent = parentOf(f);
    childFolders.set(parent, [...(childFolders.get(parent) ?? []), f]);
  }
  for (const f of files) {
    const parent = parentOf(f);
    childFiles.set(parent, [...(childFiles.get(parent) ?? []), f]);
  }

  const rows: TreeRow[] = [];
  const walk = (folder: string, depth: number) => {
    const byName = (a: string, b: string) => compareNames(baseName(a), baseName(b));
    for (const f of [...(childFolders.get(folder) ?? [])].sort(byName)) {
      const expanded = !closed.has(f);
      rows.push({ kind: "folder", path: f, name: baseName(f), depth, expanded });
      if (expanded) walk(f, depth + 1);
    }
    for (const f of [...(childFiles.get(folder) ?? [])].sort(byName)) {
      rows.push({ kind: "file", path: f, name: baseName(f), depth });
    }
  };
  walk("", 0);
  return rows;
}

/** 名前の変更の欄で、初めに選んでおく範囲（[頭, 終わり)）。ファイルなら拡張子の前まで、フォルダなら全体。 */
export function renameSelection(path: string, kind: TreeRow["kind"]): [number, number] {
  if (kind === "folder") return [0, path.length];
  const name = baseName(path);
  const dot = name.lastIndexOf(".");
  // 拡張子は 2 文字目より後の . から（3.3 節の名前の決まりと同じ）
  return dot >= 1 ? [0, path.length - (name.length - dot)] : [0, path.length];
}
