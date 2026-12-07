import { useLayoutEffect, useMemo, useRef } from "react";
import { Panel } from "#/components/common/Panel";
import { LinkOrderRow, UnlinkedFileRow } from "#/components/editor/LinkOrderRow";
import { useEditor } from "#/hooks/useEditor";
import { hexWord } from "#/viewModel/format";

// リンクの順のパネル（画面のデザインの段階 4b の「リンクの順」。docs/design/basic/frontend.md 3.11 節）。
// エディタの画面の左の列の、ファイルのツリーの下に置く。
// - 見出し「リンクの順」と、その下に説明（gray-500 の 12px）。
// - リンクの順の 1 ファイルを 1 行にする（LinkOrderRow）。先頭の番地は、リンクの結果の programs のうち、
//   そのファイルの最初のプログラムの base。リンクの結果にエラーがあるとき（image が null）と、プログラムがないときは出さない。
// - 「上へ」「下へ」の後も、フォーカスを動かしたファイルの同じボタンに残す。押せなくなったら、もう一方のボタンへ移す。
//   行は並べ替えで DOM から外れることがあり、外れるとフォーカスが消えるので、描いた後に目印（data-move、data-link-path）で探して戻す。
// - リンクしないファイルがあれば、区切りの線の下に「リンクしないファイル」の見出しと一覧を置く（ツリーの並び）。
// - リンクの順が空なら、一覧の代わりに案内の文を出す。

type Move = "up" | "down";

export function LinkOrderPanel() {
  const { view, actions } = useEditor();
  const files = view.getFiles();
  const linkOrder = view.getLinkOrder();
  const selected = view.getSelected();
  const build = view.getBuild();
  const list = useRef<HTMLOListElement>(null);
  // 動かした後にフォーカスを戻す先
  const refocus = useRef<{ path: string; move: Move } | null>(null);

  const bases = useMemo(() => {
    const map = new Map<string, string>();
    if (build.image === null) return map;
    for (const p of build.programs) if (!map.has(p.file)) map.set(p.file, hexWord(p.base));
    return map;
  }, [build]);
  const unlinked = useMemo(() => {
    const linked = new Set(linkOrder);
    return files.filter((f) => !linked.has(f));
  }, [files, linkOrder]);

  useLayoutEffect(() => {
    const target = refocus.current;
    const ol = list.current;
    if (target === null || ol === null) return;
    refocus.current = null;
    const find = (move: Move) => ol.querySelector<HTMLButtonElement>(`button[data-link-path="${CSS.escape(target.path)}"][data-move="${move}"]`);
    const same = find(target.move);
    if (same === null) return;
    if (!same.disabled) same.focus();
    else find(target.move === "up" ? "down" : "up")?.focus();
  });

  const move = (path: string, dir: Move) => {
    refocus.current = { path, move: dir };
    if (dir === "up") actions.moveUp(path);
    else actions.moveDown(path);
  };

  return (
    <Panel title="リンクの順" note="上から順に 0000 から並べる。先頭のプログラムの実行開始は 0010" headerClassName="flex-col items-start gap-1">
      {linkOrder.length === 0 ? (
        <p className="m-0 px-3.5 py-3 text-sm text-gray-500">リンクするファイルがありません。</p>
      ) : (
        <ol ref={list} aria-label="リンクするファイル" className="m-0 flex list-none flex-col gap-px p-1.5">
          {linkOrder.map((path, i) => (
            <LinkOrderRow
              key={path}
              path={path}
              number={i + 1}
              base={bases.get(path) ?? null}
              selected={path === selected}
              first={i === 0}
              last={i === linkOrder.length - 1}
              onSelect={() => actions.select(path)}
              onMoveUp={() => move(path, "up")}
              onMoveDown={() => move(path, "down")}
              onUnlink={() => actions.unlink(path)}
            />
          ))}
        </ol>
      )}
      {unlinked.length > 0 && (
        <div className="border-t border-gray-200 px-1.5 pt-2 pb-1.5">
          <h3 className="m-0 px-2 pt-0.5 pb-1.5 text-xs font-medium text-gray-500">リンクしないファイル</h3>
          <ul className="m-0 list-none p-0">
            {unlinked.map((path) => (
              <UnlinkedFileRow key={path} path={path} onLink={() => actions.link(path)} />
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
