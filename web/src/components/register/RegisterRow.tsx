import { twMerge } from "tailwind-merge";
import { hexWord, signedDecimal } from "#/viewModel/format";

// レジスタのパネルの 1 行（PR、SP、GR0〜7）。名前と 16 進の値を出し、GR には符号付き 10 進を添える。
// focused ならメインカラーの行（地 blue-50、値 blue-600）、changed なら値をアクセントカラー（orange-700）にする。
// 両方なら、値はアクセントカラーを優先する（docs/design/basic/frontend.md 2.2 節）。

export type RegisterRowProps = {
  name: string;
  value: number;
  /** 符号付き 10 進を添えるか（GR だけ）。 */
  showDecimal?: boolean;
  /** メインカラーの行にするか（メモリのダンプの「PR へ」「SP へ」で追っているレジスタ）。 */
  focused?: boolean;
  /** 最新のステップで値が変わったか。 */
  changed?: boolean;
};

export function RegisterRow({ name, value, showDecimal = false, focused = false, changed = false }: RegisterRowProps) {
  return (
    <div className={twMerge("flex items-baseline gap-2 rounded-sm px-2 py-1.5", focused && "bg-blue-50")}>
      <span className="w-12 shrink-0 font-mono text-sm font-semibold text-gray-700">{name}</span>
      <span className={twMerge("grow font-mono text-base font-medium text-gray-900", focused && "text-blue-600", changed && "text-orange-700")}>
        {hexWord(value)}
      </span>
      {showDecimal && <span className="text-right font-mono text-xs text-gray-500">{signedDecimal(value)}</span>}
    </div>
  );
}
