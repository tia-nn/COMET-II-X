// プロジェクトの中のパスの計算（docs/design/basic/frontend.md 3.3 節、3.10 節、detail/frontend.md 4.2 節）。
// React を知らない関数にして、Node.js でテストする。
// - パスは `/` で区切る（例: kernel/boot.cas）。頭のフォルダは空の文字列。
// - 名前の決まり: 前後の空白を落とし、区切った 1 つ 1 つが空のもの、`.` か `..` のもの、`\` を含むものは使えない。
//   ファイルは、最後の 1 つに拡張子がなければ `.cas` を足す。
// - ツリーの並び: フォルダごとに、フォルダを先に、ファイルを後に、それぞれ名前の順。

/** パスを区切った 1 つ 1 つが使えるか。 */
function validSegment(segment: string): boolean {
  return segment !== "" && segment !== "." && segment !== ".." && !segment.includes("\\");
}

/** 入力をフォルダのパスに直す。使えなければ undefined。 */
export function normalizeFolderPath(input: string): string | undefined {
  const path = input.trim();
  if (path === "") return undefined;
  return path.split("/").every(validSegment) ? path : undefined;
}

/** 入力をファイルのパスに直す。最後の 1 つに拡張子がなければ（2 文字目より後に . がなければ）.cas を足す。使えなければ undefined。 */
export function normalizeFilePath(input: string): string | undefined {
  const path = normalizeFolderPath(input);
  if (path === undefined) return undefined;
  return baseName(path).lastIndexOf(".") > 0 ? path : `${path}.cas`;
}

/** パスの最後の 1 つ。 */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** パスの入っているフォルダ。頭なら ""。 */
export function parentOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/** フォルダ（頭なら ""）と名前をつなぐ。 */
export function joinPath(folder: string, name: string): string {
  return folder === "" ? name : `${folder}/${name}`;
}

/** パスの入っているフォルダをすべて、外側から並べる（kernel/a/b.cas → kernel、kernel/a）。 */
export function ancestorsOf(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"));
}

/** path が folder の中（どの段でも）にあるか。 */
export function isInside(path: string, folder: string): boolean {
  return path.startsWith(`${folder}/`);
}

/** folder の中のパスを、to の中に移したパス。中になければそのまま。 */
export function movePath(path: string, folder: string, to: string): string {
  if (path === folder) return to;
  return isInside(path, folder) ? to + path.slice(folder.length) : path;
}

/**
 * 重ならない名前。`stem` + `ext`、あれば `stem-2` + `ext`、`stem-3` + `ext` …（docs/design/basic/frontend.md 3.10 節）。
 * @param taken フォルダの中で使われているパスか
 */
export function uniquePath(folder: string, stem: string, ext: string, taken: (path: string) => boolean): string {
  for (let n = 1; ; n++) {
    const path = joinPath(folder, n === 1 ? `${stem}${ext}` : `${stem}-${n}${ext}`);
    if (!taken(path)) return path;
  }
}

/** 名前の比べ方（ツリーの並び）。UTF-16 の符号の順。 */
function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * ファイルをツリーの並び（フォルダごとに、フォルダを先に、ファイルを後に、それぞれ名前の順）に並べる。
 * フォルダは、ファイルのパスから分かるものだけで並びが決まるので、フォルダの一覧は要らない。
 */
export function treeOrder(files: Iterable<string>): string[] {
  return [...files].sort((a, b) => {
    const pa = a.split("/");
    const pb = b.split("/");
    for (let i = 0; ; i++) {
      const lastA = i === pa.length - 1;
      const lastB = i === pb.length - 1;
      const na = pa[i] ?? "";
      const nb = pb[i] ?? "";
      if (na !== nb || lastA !== lastB) {
        // 同じ段で、フォルダ（まだ続く）をファイル（最後）より先にする
        if (lastA !== lastB) return lastA ? 1 : -1;
        return compareNames(na, nb);
      }
      if (lastA) return 0;
    }
  });
}
