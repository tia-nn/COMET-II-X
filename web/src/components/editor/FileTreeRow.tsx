import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { twMerge } from "tailwind-merge";
import { ChevronIcon } from "#/components/icon/ChevronIcon";
import { DeleteIcon } from "#/components/icon/DeleteIcon";
import { FileIcon } from "#/components/icon/FileIcon";
import { FolderIcon } from "#/components/icon/FolderIcon";
import { RenameIcon } from "#/components/icon/RenameIcon";
import { renameSelection, type TreeRow } from "#/editor/projectTree";

// ファイルのツリーの 1 行（画面のデザインの段階 4b の「ファイル」と、「コンポーネント集: エディタの画面」の「ファイルのツリーの行」）。
// docs/design/basic/frontend.md 3.10 節。高さ 32px。段ごとに左を 18px 空ける。
// - フォルダの行: 開閉の矢印（開いていれば 90° 回す）、フォルダのアイコン、名前（gray-700、太さ 500）。押すと onPress（開閉）。aria-expanded。
// - ファイルの行: ファイルのアイコン、名前（等幅、gray-900）。押すと onPress（選ぶ）。
//   選んでいる行は地 blue-50、名前とアイコンは blue-800 の太字、aria-current。リンクしないファイルは名前を gray-500 にし「リンクしない」。
//   エラーがあれば右端にエラーの数（red-50 / red-800 の丸。読み上げは「エラー N 件」）。
//   名前は最小 48px を残し、収まらなければ「リンクしない」のほうを先に省略する。
// - 右端に「名前の変更」「削除」のアイコンのボタン（28px 四方、gray-500）。選んでいる行、マウスを載せた行、行の中にフォーカスがある行だけに出す。
//   マウスを載せた行は地を gray-50 にする（選んでいる行は blue-50 のまま）。
// - F2 で名前の変更を始める（onStartRename）。
// - 名前の変更中は、名前を入力欄にする（白の地に内側の blue-600 の線）。欄にはプロジェクトの頭からのパスを出し、
//   ファイルなら拡張子の前までを選んでおく。Enter とフォーカスが外れたときに onRename に渡し、Esc で onCancelRename。

export type FileTreeRowProps = {
  row: TreeRow;
  /** 選んでいるファイルの行か。 */
  selected?: boolean;
  /** リンクの順に入っていないファイルの行か。 */
  unlinked?: boolean;
  /** そのファイルを指すエラーの数。 */
  errorCount?: number;
  /** 名前の変更中か。 */
  renaming?: boolean;
  onPress: () => void;
  onStartRename: () => void;
  /** 打った名前（プロジェクトの頭からのパス）。 */
  onRename: (to: string) => void;
  onCancelRename: () => void;
  onRemove: () => void;
};

/** 行の右端のアイコンのボタン。 */
const actionButton =
  "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-transparent text-gray-500 hover:bg-gray-100 hover:text-gray-900 " +
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600";

export function FileTreeRow({
  row,
  selected = false,
  unlinked = false,
  errorCount = 0,
  renaming = false,
  onPress,
  onStartRename,
  onRename,
  onCancelRename,
  onRemove,
}: FileTreeRowProps) {
  const folder = row.kind === "folder";
  // 段ごとに 18px（4.5 の目盛り）。頭の段は 6px
  const indent = { paddingLeft: `calc(var(--spacing) * ${1.5 + row.depth * 4.5})` };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "F2" && !renaming) {
      e.preventDefault();
      onStartRename();
    }
  };

  return (
    <li onKeyDown={onKeyDown} className={twMerge("group flex items-center gap-0.5 rounded-md pr-0.5", selected ? "bg-blue-50" : "hover:bg-gray-50")}>
      {renaming ? (
        <div style={indent} className="flex min-h-8 min-w-0 flex-1 items-center gap-1.5 pr-2">
          <RowIcons folder={folder} expanded={row.kind === "folder" && row.expanded} selected={selected} />
          <RenameInput path={row.path} kind={row.kind} onRename={onRename} onCancel={onCancelRename} />
        </div>
      ) : (
        <button
          type="button"
          onClick={onPress}
          aria-expanded={row.kind === "folder" ? row.expanded : undefined}
          aria-current={selected ? "true" : undefined}
          style={indent}
          className={
            "flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md bg-transparent pr-2 text-left font-sans text-sm " +
            "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
          }
        >
          <RowIcons folder={folder} expanded={row.kind === "folder" && row.expanded} selected={selected} />
          <span
            className={twMerge(
              "min-w-12 flex-1 truncate",
              folder ? "font-medium text-gray-700" : twMerge("font-mono text-gray-900", unlinked && "text-gray-500", selected && "font-semibold text-blue-800"),
            )}
          >
            {row.name}
          </span>
          {!folder && unlinked && <span className="min-w-0 truncate text-xs text-gray-500">リンクしない</span>}
          {!folder && errorCount > 0 && (
            <span className="min-w-5 shrink-0 rounded-full bg-red-50 px-1.5 py-px text-center font-mono text-xs font-semibold text-red-800">
              <span aria-hidden="true">{errorCount}</span>
              <span className="sr-only">エラー {errorCount} 件</span>
            </span>
          )}
        </button>
      )}
      {!renaming && (
        <span className={twMerge("flex shrink-0 gap-0.5", !selected && "invisible group-focus-within:visible group-hover:visible")}>
          <button type="button" onClick={onStartRename} aria-label={`${row.name} の名前を変える`} title="名前の変更" className={actionButton}>
            <RenameIcon />
          </button>
          <button type="button" onClick={onRemove} aria-label={`${row.name} を削除`} title="削除" className={actionButton}>
            <DeleteIcon />
          </button>
        </span>
      )}
    </li>
  );
}

/** 行の頭の、開閉の矢印の欄（ファイルでは空ける）と、フォルダかファイルのアイコン。 */
function RowIcons({ folder, expanded, selected }: { folder: boolean; expanded: boolean; selected: boolean }) {
  return (
    <>
      <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
        {folder && <ChevronIcon className={twMerge("size-3.5 text-gray-500 transition-transform", expanded && "rotate-90")} />}
      </span>
      {folder ? <FolderIcon className="shrink-0 text-gray-500" /> : <FileIcon className={twMerge("shrink-0", selected ? "text-blue-800" : "text-gray-500")} />}
    </>
  );
}

/** 名前の変更の入力欄。出したときにフォーカスを移し、初めの範囲を選んでおく。 */
function RenameInput({ path, kind, onRename, onCancel }: { path: string; kind: TreeRow["kind"]; onRename: (to: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(path);
  const input = useRef<HTMLInputElement>(null);
  // Enter で決めた後に、外れたフォーカスでもう一度渡さないための印
  const done = useRef(false);

  useEffect(() => {
    const el = input.current;
    if (el === null) return;
    el.focus();
    const [from, to] = renameSelection(path, kind);
    el.setSelectionRange(from, to);
  }, [path, kind]);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) onRename(value);
    else onCancel();
  };

  return (
    <input
      ref={input}
      value={value}
      aria-label={`${path} の新しい名前`}
      spellCheck={false}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          finish(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
      className="h-7 min-w-0 flex-1 rounded-sm bg-white px-1.5 font-mono text-sm text-gray-900 outline-none ring-2 ring-blue-600 ring-inset"
    />
  );
}
