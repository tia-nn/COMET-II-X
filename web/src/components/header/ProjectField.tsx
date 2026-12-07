import { useRef, useState } from "react";
import { FolderIcon } from "#/components/icon/FolderIcon";
import { NewFolderIcon } from "#/components/icon/NewFolderIcon";
import { OpenIcon } from "#/components/icon/OpenIcon";
import { SaveIcon } from "#/components/icon/SaveIcon";

// プロジェクトの欄（画面のデザインの「コンポーネント集: エディタの画面」の「プロジェクトの欄」）。高さ 44px。
// docs/design/basic/frontend.md 3.2 節。段階 4a のソースのファイルの欄と同じ形。
// 左に名前（幅 208px。フォルダのアイコン）、右に「新規」「開く」「保存」を 1 つの枠にまとめる。名前が収まらなければ … で省略し、ホバーで全部を出す。
// 未保存の印は出さない（プロジェクトはブラウザに自動で保存するため）。
// 「開く」はブラウザのファイルの選択（.zip）を出し、選んだファイルを onOpen で渡す。読み込みはしない。
// 名前は入力欄にする。打つ間はここで持ち、Enter とフォーカスが外れたときに onRename に渡す。Esc は元の名前に戻してフォーカスを外す（渡さない）。
// 渡した名前をどう直すかは受け取る側が決め（3.3 節）、欄は渡された name を出し直す。

export type ProjectFieldProps = {
  /** プロジェクトの名前。 */
  name: string;
  onNew: () => void;
  /** 選ばれた zip のファイル。 */
  onOpen: (file: File) => void;
  onSave: () => void;
  /** 名前を書き換えたとき（Enter かフォーカスが外れたとき）。 */
  onRename: (name: string) => void;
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

export function ProjectField({ name, onNew, onOpen, onSave, onRename }: ProjectFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // 打っている途中の名前。打っていなければ null（渡された name を出す）
  const [draft, setDraft] = useState<string | null>(null);
  // Esc で外したときは、blur で渡さない
  const cancelled = useRef(false);

  return (
    <fieldset aria-label="プロジェクト" className="flex h-11 min-w-0 overflow-hidden rounded-md border border-gray-300">
      {/* 省略した名前はホバーで全部見られる */}
      <div className="flex w-52 grow items-center gap-2 bg-gray-50 px-3 text-sm" title={name}>
        <FolderIcon className="shrink-0 text-gray-500" />
        <input
          type="text"
          aria-label="プロジェクトの名前"
          value={draft ?? name}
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
      </div>
      <button type="button" onClick={onNew} className={segmentButton}>
        <NewFolderIcon />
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
        accept=".zip"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // 同じファイルをもう一度選んでも onChange が起きるよう、選んだものを空にしておく
          e.target.value = "";
          if (file !== undefined) onOpen(file);
        }}
      />
    </fieldset>
  );
}
