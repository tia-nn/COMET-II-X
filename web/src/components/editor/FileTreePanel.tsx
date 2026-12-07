import { type ReactNode, useMemo, useRef, useState } from "react";
import { Panel } from "#/components/common/Panel";
import { FileTreeRow } from "#/components/editor/FileTreeRow";
import { AddFileIcon } from "#/components/icon/AddFileIcon";
import { NewFileIcon } from "#/components/icon/NewFileIcon";
import { NewFolderIcon } from "#/components/icon/NewFolderIcon";
import { ancestorsOf } from "#/editor/projectPath";
import { treeRows } from "#/editor/projectTree";
import { useEditor } from "#/hooks/useEditor";

// ファイルのツリーのパネル（画面のデザインの段階 4b の「ファイル」。docs/design/basic/frontend.md 3.10 節）。
// エディタの画面の左の列の上に置く。
// - 見出し「ファイル」と、右端に「新しいファイル」「新しいフォルダ」「ファイルを加える」のアイコンのボタン（36px 四方、gray-700）。
// - 木の行は editor/projectTree.ts で並べる（フォルダを先に、名前の順）。閉じたフォルダの中は出さない。
// - 開閉と、名前を変えている行は、ここの useState に持ち、保存しない。初めはすべて開く。
// - プロジェクトは EditorContext の EditorView から読み、操作は EditorActions に渡す。
// - 新しいファイルとフォルダは、作った後にその行の名前の変更を始める。閉じたフォルダの中に作ったら、そのフォルダを開く。
// - 「ファイルを加える」はブラウザのファイルの選択を出し（.cas、いくつでも）、選んだファイルを UTF-8 の文字として読んで加える。
//   1 つでも読めなかったら、alert で知らせて何も変えない。

export function FileTreePanel() {
  const { view, actions } = useEditor();
  const files = view.getFiles();
  const folders = view.getFolders();
  const linkOrder = view.getLinkOrder();
  const selected = view.getSelected();
  const build = view.getBuild();
  const unlinkedErrors = view.getUnlinkedErrors();
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => treeRows(files, folders, closed), [files, folders, closed]);
  // ファイルごとのエラーの数（リンクの結果とリンクしないファイルの両方）
  const errorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of [...build.errors, ...unlinkedErrors]) counts.set(e.file, (counts.get(e.file) ?? 0) + 1);
    return counts;
  }, [build, unlinkedErrors]);

  /** その行が見えるように、入っているフォルダを開いてから、名前の変更を始める。 */
  const startRename = (path: string) => {
    const ancestors = ancestorsOf(path);
    if (ancestors.some((a) => closed.has(a))) setClosed(new Set([...closed].filter((c) => !ancestors.includes(c))));
    setRenaming(path);
  };

  const toggle = (path: string) => {
    const next = new Set(closed);
    if (!next.delete(path)) next.add(path);
    setClosed(next);
  };

  const addFiles = (list: FileList | null) => {
    if (list === null || list.length === 0) return;
    const chosen = [...list];
    Promise.all(chosen.map((f) => f.text().then((text) => ({ name: f.name, text })))).then(
      (read) => actions.addFiles(read),
      (e: unknown) => {
        console.error(e);
        alert(`${chosen.map((f) => f.name).join("、")} を読み込めませんでした。`);
      },
    );
  };

  return (
    <Panel
      title="ファイル"
      headerClassName="flex-nowrap gap-1 py-1.5 pr-1.5 pl-3.5"
      actions={
        <div className="ml-auto flex gap-1">
          <HeaderButton label="新しいファイル" onClick={() => startRename(actions.newFile())}>
            <NewFileIcon className="size-4.5" />
          </HeaderButton>
          <HeaderButton label="新しいフォルダ" onClick={() => startRename(actions.newFolder())}>
            <NewFolderIcon className="size-4.5" />
          </HeaderButton>
          <HeaderButton label="ファイルを加える" onClick={() => fileInput.current?.click()}>
            <AddFileIcon className="size-4.5" />
          </HeaderButton>
          <input
            ref={fileInput}
            type="file"
            accept=".cas"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              // 同じファイルをもう一度選んでも change が来るように空にする
              e.target.value = "";
            }}
          />
        </div>
      }
    >
      <ul aria-label="ファイルのツリー" className="m-0 flex list-none flex-col gap-px p-1.5">
        {rows.map((row) => (
          <FileTreeRow
            key={`${row.kind}:${row.path}`}
            row={row}
            selected={row.kind === "file" && row.path === selected}
            unlinked={row.kind === "file" && !linkOrder.includes(row.path)}
            errorCount={row.kind === "file" ? (errorCounts.get(row.path) ?? 0) : 0}
            renaming={renaming === row.path}
            onPress={() => (row.kind === "folder" ? toggle(row.path) : actions.select(row.path))}
            onStartRename={() => startRename(row.path)}
            onRename={(to) => {
              setRenaming(null);
              actions.rename(row.path, to);
            }}
            onCancelRename={() => setRenaming(null)}
            onRemove={() => actions.remove(row.path)}
          />
        ))}
      </ul>
    </Panel>
  );
}

/** 見出しのアイコンのボタン（36px 四方、gray-700）。読み上げの名前とホバーの説明は label。 */
function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={
        "flex size-9 cursor-pointer items-center justify-center rounded-md bg-transparent text-gray-700 hover:bg-gray-100 active:bg-gray-200 " +
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
      }
    >
      {children}
    </button>
  );
}
