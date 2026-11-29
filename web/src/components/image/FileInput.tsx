import { type ReactNode, useRef } from "react";
import { twMerge } from "tailwind-merge";
import { FileIcon } from "../icon/FileIcon";
import { OpenIcon } from "../icon/OpenIcon";

// ファイルの欄（画面のデザインの「コンポーネント集」の「入力と表示の欄」のファイル）。高さ 40px。
// 左に開いているファイルの名前、右に「開く」ボタンを 1 つの枠にまとめる。
// 置いた場所の幅いっぱいに伸び、名前の部分が残りの幅を使う（イメージのパネルの見出しの下に置く。docs/design/frontend.md 4.5 節）。
// 「開く」を押すとブラウザのファイルの選択を出し、選んだファイルを onSelect で渡す。
// 読み込みと形式の判定はしない。開けなかったときは、使う側が invalid を渡す
// （docs/design/frontend.md 4.5 節。枠は orange-700、名前の地は orange-50）。
// 「開く」の右に、もう 1 つボタンを置ける（extraButton。イメージのパネルの「エディタから読み込む」。5.4 節）。
// 押せないときは、地を gray-100、文字を gray-400 にする（デザインのコンポーネント集: 実行の画面）。

/** 「開く」の右に置くボタン。 */
export type FileInputExtraButton = {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** ホバーで出す説明。押せない理由など。 */
  title?: string;
};

export type FileInputProps = {
  /** 表示するファイルの名前。まだ何も開いていなければ undefined（「ファイル未選択」と出す）。 */
  fileName?: string;
  /** 選ばれたファイル。 */
  onSelect: (file: File) => void;
  /** 開けなかったとき true。 */
  invalid?: boolean;
  /** 選べるファイルの種類（input の accept）。 */
  accept?: string;
  /** まとまりの名前。読み上げに使う。 */
  "aria-label"?: string;
  /** 「開く」の右に置くボタン。 */
  extraButton?: FileInputExtraButton;
};

/** 枠の中のボタン（「開く」と extraButton）の見た目。 */
function buttonClassName(invalid: boolean): string {
  return twMerge(
    // レイアウト
    "flex shrink-0 items-center gap-1.5",
    // 大きさ
    "px-3.5",
    // 文字
    "font-sans text-sm font-medium",
    // 見た目（左に区切りの線）
    "border-l border-gray-300 bg-white text-gray-900 cursor-pointer",
    invalid && "border-orange-700",
    // ホバーと押したとき（普通のボタンと同じ地）
    "hover:bg-gray-50 active:bg-gray-100",
    // 押せないとき
    "disabled:cursor-default disabled:bg-gray-100 disabled:text-gray-400",
    // フォーカス（外枠が角で切り取るので内側に出す）
    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600",
  );
}

export function FileInput({
  fileName,
  onSelect,
  invalid = false,
  accept,
  "aria-label": label = "イメージのファイル",
  extraButton,
}: FileInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      role="group"
      aria-label={label}
      className={twMerge("flex h-10 w-full overflow-hidden rounded-md border border-gray-300", invalid && "border-orange-700")}
    >
      {/* 名前の部分は残りの幅を使い、収まらない名前は ... で省略する。省略した名前はホバーで全部見られる */}
      <div className={twMerge("flex min-w-0 flex-1 items-center gap-2 px-3 bg-gray-50 text-sm", invalid && "bg-orange-50")} title={fileName}>
        <FileIcon className="shrink-0 text-gray-500" />
        {fileName === undefined
          ? <span className="truncate font-sans text-gray-400">ファイル未選択</span>
          : <span className="truncate font-mono text-gray-900">{fileName}</span>}
      </div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={buttonClassName(invalid)}
      >
        <OpenIcon />
        開く
      </button>
      {extraButton !== undefined && (
        <button
          type="button"
          onClick={extraButton.onClick}
          disabled={extraButton.disabled}
          title={extraButton.title}
          className={buttonClassName(invalid)}
        >
          {extraButton.icon}
          {extraButton.label}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // 同じファイルをもう一度選んでも onChange が起きるよう、選んだものを空にしておく
          e.target.value = "";
          if (file !== undefined) onSelect(file);
        }}
      />
    </div>
  );
}
