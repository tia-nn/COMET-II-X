// ファイルごとの編集の状態（CodeMirror の EditorState）を、プロジェクトのファイルの変わりに合わせる手順
// （docs/design/detail/frontend.md 4.2 節）。React と CodeMirror を知らない関数にして、Node.js でテストする。
// - 持っているパスのうち、プロジェクトにもうないもの（消したか、名前を変えたもの）は捨てる。
// - ただし、名前を変えたファイルは新しいパスへ移す（仮置き）。プロジェクトは名前の変更を知らせないので、
//   なくなったパスと新しく現れたパス（状態を持っていないもの）を中身で突き合わせ、中身が同じものが 1 組だけなら移す。
//   中身が同じものが 2 組以上あれば（空のファイルがいくつもあるなど）、どれがどれか分からないので移さずに捨てる。

/** 持っている状態をどうするか。 */
export type StateChanges = {
  /** 新しいパスへ移すもの（[元のパス, 新しいパス]）。 */
  moves: [string, string][];
  /** 捨てるもの。 */
  removed: string[];
};

/**
 * @param stored 状態を持っているパス
 * @param files プロジェクトの今のファイルのパス
 * @param storedDoc 持っている状態の中身
 * @param sourceOf プロジェクトのファイルの今の中身
 */
export function reconcileStates(
  stored: Iterable<string>,
  files: readonly string[],
  storedDoc: (path: string) => string,
  sourceOf: (path: string) => string,
): StateChanges {
  const storedSet = new Set(stored);
  const fileSet = new Set(files);
  const orphans = [...storedSet].filter((p) => !fileSet.has(p));
  if (orphans.length === 0) return { moves: [], removed: [] };
  const newcomers = files.filter((p) => !storedSet.has(p));

  const group = (paths: readonly string[], docOf: (path: string) => string) => {
    const byDoc = new Map<string, string[]>();
    for (const p of paths) {
      const doc = docOf(p);
      byDoc.set(doc, [...(byDoc.get(doc) ?? []), p]);
    }
    return byDoc;
  };
  const orphansByDoc = group(orphans, storedDoc);
  const newcomersByDoc = group(newcomers, sourceOf);

  const moves: [string, string][] = [];
  const removed: string[] = [];
  for (const [doc, from] of orphansByDoc) {
    const to = newcomersByDoc.get(doc) ?? [];
    const [first] = from;
    const [target] = to;
    if (from.length === 1 && to.length === 1 && first !== undefined && target !== undefined) {
      moves.push([first, target]);
    } else {
      removed.push(...from);
    }
  }
  return { moves, removed };
}
