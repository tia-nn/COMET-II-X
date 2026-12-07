// プロジェクトと zip の間の直し（docs/design/basic/frontend.md 3.3 節、detail/frontend.md 4.2 節）。
// React を知らない関数にして、Node.js でテストする。zip の読み書きは fflate の同期の API で行う。
// - zip の中身: すべてのファイル、空のフォルダの項目（名前が / で終わる）、頭の project.json。
// - project.json: { "format": "comet2x-project", "version": 1, "link": [パス, …] }（仮置き）。リンクの順だけを書く。
// - 読むとき: .cas のファイルと、フォルダの項目と、ファイルを入れたフォルダを読む。ほかのファイルは読まずに数える。
//   すべての項目が 1 つのフォルダの下にあり、頭に project.json がなければ、そのフォルダを外して読む。

import { strToU8, unzipSync, zipSync } from "fflate";
import { ancestorsOf, isInside, normalizeFilePath, normalizeFolderPath } from "#/editor/projectPath";

/** zip の頭に置く、リンクの順のファイルの名前。 */
export const PROJECT_JSON = "project.json";

/** project.json の format の欄。 */
export const PROJECT_FORMAT = "comet2x-project";

/** project.json の version の欄。 */
export const PROJECT_VERSION = 1;

/** zip に書くもの、zip から読んだもの。 */
export type ProjectContents = {
  /** パスと中身。 */
  files: { path: string; source: string }[];
  /** フォルダのパス。ファイルを入れたフォルダも含む。 */
  folders: string[];
  /** リンクの順。 */
  link: string[];
};

/** zip から読んだもの。 */
export type ReadProject = ProjectContents & {
  /** 読まなかったファイル（.cas でないもの、パスが使えないもの）の数。project.json とフォルダの項目は数えない。 */
  skipped: number;
};

/** プロジェクトを zip にする。 */
export function writeProjectZip(project: ProjectContents): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  const json = { format: PROJECT_FORMAT, version: PROJECT_VERSION, link: project.link };
  entries[PROJECT_JSON] = strToU8(`${JSON.stringify(json, null, 2)}\n`);
  for (const f of project.files) {
    entries[f.path] = strToU8(f.source);
  }
  // 空のフォルダ（中にファイルもフォルダもないもの）だけを、項目として書く。ほかは中のファイルのパスで分かる
  for (const folder of project.folders) {
    const used = project.files.some((f) => isInside(f.path, folder)) || project.folders.some((g) => isInside(g, folder));
    if (!used) entries[`${folder}/`] = new Uint8Array(0);
  }
  return zipSync(entries);
}

/** zip を読んでプロジェクトの中身にする。zip として読めないとき、中身が UTF-8 として読めないときは例外を投げる。 */
export function readProjectZip(bytes: Uint8Array): ReadProject {
  let names: [string, Uint8Array][] = Object.entries(unzipSync(bytes));
  // フォルダを丸ごと zip にしたもの: 頭の 1 つのフォルダを外す
  const top = commonTopFolder(names.map(([name]) => name));
  if (top !== undefined) {
    names = names.map(([name, data]) => [name.slice(top.length + 1), data] as [string, Uint8Array]).filter(([name]) => name !== "");
  }

  const decoder = new TextDecoder("utf-8", { fatal: true });
  const files: ReadProject["files"] = [];
  const folders = new Set<string>();
  let projectJson: string | undefined;
  let skipped = 0;
  for (const [name, data] of names) {
    if (name.endsWith("/")) {
      const folder = normalizeFolderPath(name.slice(0, -1));
      if (folder !== undefined) {
        folders.add(folder);
        for (const a of ancestorsOf(folder)) folders.add(a);
      }
      continue;
    }
    if (name === PROJECT_JSON) {
      projectJson = decoder.decode(data);
      continue;
    }
    const path = name.toLowerCase().endsWith(".cas") ? normalizeFilePath(name) : undefined;
    if (path === undefined || path !== name) {
      skipped++;
      continue;
    }
    files.push({ path, source: decoder.decode(data) });
    for (const a of ancestorsOf(path)) folders.add(a);
  }

  const paths = files.map((f) => f.path);
  const link = projectJson !== undefined ? parseLink(projectJson, paths) : undefined;
  return { files, folders: [...folders], link: link ?? [...paths].sort(), skipped };
}

/** すべての項目が 1 つのフォルダの下にあり、頭に project.json がなければ、そのフォルダの名前。 */
function commonTopFolder(names: string[]): string | undefined {
  if (names.length === 0 || names.includes(PROJECT_JSON)) return undefined;
  const first = names[0]?.split("/")[0] ?? "";
  if (first === "") return undefined;
  return names.every((n) => n.startsWith(`${first}/`)) ? first : undefined;
}

/** project.json からリンクの順を読む。読めなければ undefined。zip にないファイルと、2 回目に現れたものは落とす。 */
function parseLink(text: string, paths: readonly string[]): string[] | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const { format, link } = value as Record<string, unknown>;
  if (format !== PROJECT_FORMAT || !Array.isArray(link)) return undefined;
  const result: string[] = [];
  for (const p of link) {
    if (typeof p === "string" && paths.includes(p) && !result.includes(p)) result.push(p);
  }
  return result;
}
