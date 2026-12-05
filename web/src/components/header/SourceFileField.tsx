import { useRef, useState } from "react";
import { FileIcon } from "#/components/icon/FileIcon";
import { NewFileIcon } from "#/components/icon/NewFileIcon";
import { OpenIcon } from "#/components/icon/OpenIcon";
import { SaveIcon } from "#/components/icon/SaveIcon";

// ソースのファイルの欄（画面のデザインの「コンポーネント集: エディタの画面」）。高さ 44px。
// 左に名前（幅 208px）と未保存の印、右に「新規」「開く」「保存」を 1 つの枠にまとめる。
// 名前が収まらなければ … で省略する。未保存の印は省略しない。
// 「開く」はブラウザのファイルの選択を出し、選んだファイルを onOpen で渡す。読み込みはしない。
// onRename を渡すと、名前を入力欄にする（docs/design/frontend.md 5.2 節）。打つ間はここで持ち、
// Enter とフォーカスが外れたときに onRename に渡す。Esc は元の名前に戻してフォーカスを外す（渡さない）。
// 渡した名前をどう直すかは受け取る側が決め、欄は渡された fileName を出し直す。

export type SourceFileFieldProps = {
  /** 表示するファイルの名前。まだ名前がなければ undefined（「ファイル未選択」と出す）。 */
  fileName?: string;
  /** 保存していない変更があるとき true。 */
  dirty?: boolean;
  onNew: () => void;
  /** 選ばれたファイル。 */
  onOpen: (file: File) => void;
  onSave: () => void;
  /** 名前を書き換えたとき（Enter かフォーカスが外れたとき）。渡さなければ、名前は書き換えられない。 */
  onRename?: (fileName: string) => void;
  /** 選べるファイルの種類（input の accept）。 */
  accept?: string;
};

/** 枠の中のボタン。左に区切りの線を引く。 */
const segmentButton = [
  // レイアウト
  "flex shrink-0 items-center gap-1.5",
  // 大きさ
  "px-3",
  // 文字
  "font-sans text-sm font-medium",
  // 見た目（左に区切りの線）
  "border-l border-gray-300 bg-white text-gray-900 cursor-pointer",
  // ホバーと押したとき（普通のボタンと同じ地）
  "hover:bg-gray-50 active:bg-gray-100",
  // フォーカス（外枠が角で切り取るので内側に出す）
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600",
].join(" ");

export function SourceFileField({ fileName, dirty = false, onNew, onOpen, onSave, onRename, accept }: SourceFileFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // 打っている途中の名前。打っていなければ null（渡された fileName を出す）
  const [draft, setDraft] = useState<string | null>(null);
  // Esc で外したときは、blur で渡さない
  const cancelled = useRef(false);

  return (
    <div role="group" aria-label="ソースのファイル" className="flex h-11 overflow-hidden rounded-md border border-gray-300">
      {/* 省略した名前はホバーで全部見られる */}
      <div className="grow flex w-52 items-center gap-2 bg-gray-50 px-3 text-sm" title={fileName}>
        <FileIcon className="shrink-0 text-gray-500" />
        {fileName === undefined ? (
          <span className="truncate font-sans text-gray-400">ファイル未選択</span>
        ) : onRename === undefined ? (
          <span className="truncate font-mono text-gray-900">{fileName}</span>
        ) : (
          <input
            type="text"
            aria-label="ファイルの名前"
            value={draft ?? fileName}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.currentTarget.blur();
              } else if (e.key === "Escape") {
                cancelled.current = true;
                e.currentTarget.blur();
              }
            }}
            onBlur={() => {
              if (draft !== null && !cancelled.current) onRename(draft);
              cancelled.current = false;
              setDraft(null);
            }}
            className={
              // 名前の箱いっぱいに広げ、地は箱（gray-50）に任せる。収まらなければ … で省略する
              "-mx-1.5 h-8 min-w-0 flex-1 truncate rounded bg-transparent px-1.5 font-mono text-sm text-gray-900 " +
              // ホバーとフォーカスで白い地。フォーカスは内側に blue-600 の線
              "hover:bg-white focus:bg-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
            }
          />
        )}
        {dirty && (
          <span title="保存していない変更があります" className="ml-auto flex shrink-0 items-center gap-1 font-sans text-xs text-orange-800">
            <span aria-hidden="true" className="size-2 rounded-full bg-orange-700" />
            未保存
          </span>
        )}
      </div>
      <button type="button" onClick={onNew} className={segmentButton}>
        <NewFileIcon />
        新規
      </button>
      <button type="button" onClick={() => inputRef.current?.click()} className={segmentButton}>
        <OpenIcon />
        開く
      </button>
      <button type="button" onClick={onSave} className={segmentButton}>
        <SaveIcon />
        保存
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // 同じファイルをもう一度選んでも onChange が起きるよう、選んだものを空にしておく
          e.target.value = "";
          if (file !== undefined) onOpen(file);
        }}
      />
    </div>
  );
}
