import { twMerge } from "tailwind-merge";
import { LinkIcon } from "#/components/icon/LinkIcon";
import { MoveDownIcon } from "#/components/icon/MoveDownIcon";
import { MoveUpIcon } from "#/components/icon/MoveUpIcon";
import { UnlinkIcon } from "#/components/icon/UnlinkIcon";
import { baseName } from "#/editor/projectPath";

// リンクの順の行と、リンクしないファイルの行（画面のデザインの段階 4b の「リンクの順」と、
// 「コンポーネント集: エディタの画面」の「リンクの順の行」）。docs/design/basic/frontend.md 3.11 節。
// - リンクの順の行（高さ 36px）: 丸い番号（白の地に gray-300 の枠、1 から）、パス（等幅の 14px、gray-900、収まらなければ …）、
//   先頭の番地（等幅 12px、gray-500。無ければ出さない）、「上へ」「下へ」「外す」のアイコンのボタン（28px 四方）。
//   選んでいる行は地 blue-50。パスと番地の部分を押すと onSelect。先頭の「上へ」と最後の「下へ」は押せない（gray-300）。
//   動かすボタンには data-move（up / down）と data-link-path を付け、動かした後にパネルがフォーカスを戻すときの目印にする。
// - リンクしないファイルの行: パス（gray-500）と「加える」のボタン（白の地に gray-300 の枠、+ のアイコン）。

export type LinkOrderRowProps = {
  path: string;
  /** リンクの順の番号（1 から）。 */
  number: number;
  /** 先頭の番地（4 桁の 16 進）。出さないなら null。 */
  base: string | null;
  selected?: boolean;
  /** 先頭の行か（「上へ」を押せない）。 */
  first?: boolean;
  /** 最後の行か（「下へ」を押せない）。 */
  last?: boolean;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onUnlink: () => void;
};

const iconButton =
  "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-transparent text-gray-500 hover:bg-gray-100 hover:text-gray-900 " +
  "disabled:cursor-default disabled:bg-transparent disabled:text-gray-300 " +
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600";

export function LinkOrderRow({
  path,
  number,
  base,
  selected = false,
  first = false,
  last = false,
  onSelect,
  onMoveUp,
  onMoveDown,
  onUnlink,
}: LinkOrderRowProps) {
  const name = baseName(path);
  return (
    <li className={twMerge("flex min-h-9 items-center gap-1.5 rounded-md pr-0.5 pl-1.5", selected && "bg-blue-50")}>
      <span
        aria-hidden="true"
        className="flex size-4.5 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white font-mono text-[11px] font-semibold text-gray-700"
      >
        {number}
      </span>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={
          "flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md bg-transparent px-1 text-left font-sans " +
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
        }
      >
        <span className="min-w-0 flex-1 truncate font-mono text-sm text-gray-900">{path}</span>
        {base !== null && <span className="shrink-0 font-mono text-xs text-gray-500">{base}</span>}
      </button>
      <button
        type="button"
        onClick={onMoveUp}
        disabled={first}
        data-move="up"
        data-link-path={path}
        aria-label={`${name} を上へ`}
        title="上へ"
        className={iconButton}
      >
        <MoveUpIcon />
      </button>
      <button
        type="button"
        onClick={onMoveDown}
        disabled={last}
        data-move="down"
        data-link-path={path}
        aria-label={`${name} を下へ`}
        title="下へ"
        className={iconButton}
      >
        <MoveDownIcon />
      </button>
      <button type="button" onClick={onUnlink} aria-label={`${name} をリンクから外す`} title="外す" className={iconButton}>
        <UnlinkIcon />
      </button>
    </li>
  );
}

export type UnlinkedFileRowProps = {
  path: string;
  onLink: () => void;
};

export function UnlinkedFileRow({ path, onLink }: UnlinkedFileRowProps) {
  return (
    <li className="flex min-h-9 items-center gap-2 pr-0.5 pl-2">
      <span className="min-w-0 flex-1 truncate font-mono text-sm text-gray-500">{path}</span>
      <button
        type="button"
        onClick={onLink}
        aria-label={`${baseName(path)} をリンクに加える`}
        className={
          "flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-900 hover:bg-gray-50 " +
          "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
        }
      >
        <LinkIcon className="size-3.5" />
        加える
      </button>
    </li>
  );
}
