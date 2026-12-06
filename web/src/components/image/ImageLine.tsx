import { memo } from "react";
import { twMerge } from "tailwind-merge";
import { hexWord } from "#/viewModel/format";
import { splitImageLine } from "#/viewModel/image";

// イメージの 1 行（画面のデザインの段階 3 の「イメージ（$readmemh）」の行）。
// 左から、ブレークポイントの印、行番号、番地、行の中身（先頭の値とコメント）。高さは 24px で揃える（IMAGE_LINE_HEIGHT）。
// - ブレークポイントの印は、ワードの行（番地のある行）だけに置ける。押すと onToggleBreakpoint を呼ぶ。
//   置いていなければ、マウスを載せたときに薄い点を出す（docs/design/detail/frontend.md 3.5 節）。
// - PR の命令のワードの行は、地を blue-50 にし、番地と値を blue-900 の太字にする。
//   PR の 1 ワード目の行には、左に blue-600 の線を引く。
// - メモリとの食い違い（docs/design/basic/frontend.md 2.5 節）: その番地を書く最後の行で、値が今のメモリと違えば、
//   値の後ろに「→ 今の値」を orange-700 の太字で出す。後の行に上書きされた行は、行の中身を gray-400 で薄くする。
// 実行中は 1 フレームに 1 回パネルが描き直されるので、props が変わらない行は描き直さない（memo）。

/** 1 行の高さ（px）。行の h-6 と合わせる。 */
export const IMAGE_LINE_HEIGHT = 24;

export type ImageLineProps = {
  /** 1 から数えた行番号。 */
  no: number;
  /** 行の文字列。 */
  text: string;
  /** その行のワードの番地。ワードの行でなければ -1。 */
  address: number;
  /** PR の命令のワードの行か。 */
  pr: boolean;
  /** PR の 1 ワード目の行か。 */
  prFirst: boolean;
  /** その番地にブレークポイントがあるか。 */
  breakpoint: boolean;
  /** 値が今のメモリと違うときの、今のメモリの値。同じなら undefined。 */
  current?: number;
  /** 同じ番地を書く後の行があり、この行の値はメモリに残っていないか。 */
  overwritten?: boolean;
  onToggleBreakpoint: (address: number) => void;
};

export const ImageLine = memo(function ImageLine({
  no,
  text,
  address,
  pr,
  prFirst,
  breakpoint,
  current,
  overwritten = false,
  onToggleBreakpoint,
}: ImageLineProps) {
  const parts = splitImageLine(text);
  const hasAddress = address >= 0;
  return (
    <div
      className={twMerge(
        "flex h-6 items-center gap-1.5 border-l-3 border-transparent pr-3.5 font-mono text-sm",
        pr && "bg-blue-50",
        prFirst && "border-blue-600",
      )}
    >
      {hasAddress ? (
        <button
          type="button"
          aria-pressed={breakpoint}
          aria-label={`${hexWord(address)} のブレークポイント`}
          onClick={() => onToggleBreakpoint(address)}
          className="group flex h-6 w-5 shrink-0 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <span className={twMerge("size-2.5 rounded-full", breakpoint ? "bg-orange-700" : "group-hover:bg-gray-300")} />
        </button>
      ) : (
        <span className="w-5 shrink-0" />
      )}
      <span className="w-7 shrink-0 text-right text-xs text-gray-400">{no}</span>
      <span className={twMerge("w-11 shrink-0 text-xs text-gray-400", pr && "text-blue-900")}>{hasAddress ? hexWord(address) : ""}</span>
      <span className="whitespace-pre">
        <span
          className={twMerge(
            "text-gray-900",
            parts.kind === "directive" && "text-gray-500",
            pr && "font-semibold text-blue-900",
            overwritten && "text-gray-400",
          )}
        >
          {parts.code}
        </span>
        {current !== undefined && <span className="font-semibold text-orange-700"> → {hexWord(current)}</span>}
        <span className={twMerge("text-gray-500", overwritten && "text-gray-400")}>{parts.rest}</span>
      </span>
    </div>
  );
});
