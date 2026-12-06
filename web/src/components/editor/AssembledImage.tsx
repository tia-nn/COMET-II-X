import { twMerge } from "tailwind-merge";
import { imageLines, splitImageLine } from "#/viewModel/image";

// エディタの画面のイメージの行（画面のデザインの段階 4a の「イメージ（$readmemh）」）。docs/design/basic/frontend.md 3.7 節。
// 12px の等幅、行の高さ 20px。ワードは gray-900、@ の行と注釈は gray-500。
// 行は折り返さず、横にスクロールする。高さの上限は 360px で、中でスクロールする。
// 行番号、番地、ブレークポイントの印は出さない（実行の画面のイメージの行 ImageLine とは別の部品）。

export type AssembledImageProps = {
  /** $readmemh の形式のイメージの文字列。 */
  image: string;
};

export function AssembledImage({ image }: AssembledImageProps) {
  return (
    <div className="max-h-90 overflow-auto pt-2 pb-2.5 font-mono text-xs leading-5">
      <div className="w-max min-w-full">
        {imageLines(image).map((line, i) => {
          const parts = splitImageLine(line);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: 行は並びのまま出すだけで、並べ替えも途中への挿入もしない
            <div key={i} className="whitespace-pre px-3.5">
              <span className={twMerge("text-gray-900", parts.kind === "directive" && "text-gray-500")}>{parts.code}</span>
              <span className="text-gray-500">{parts.rest}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
