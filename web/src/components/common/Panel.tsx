import { type ReactNode, useId } from "react";
import { twMerge } from "tailwind-merge";

// パネルの外枠（画面のデザインの各パネル）。白い地を gray-200 の枠と角の丸み（rounded-lg）で囲む。
// 上に見出しの行を置き、下の線で中身と区切る。見出しの行には、題（h2）、説明、操作の順に並べる。
// 幅が足りなければ見出しの行は折り返す。並べ方を変えるときは headerClassName で上書きする
// （説明を右端に寄せるなら justify-between）。
// パネルは題で名前を付けた region にする（aria-labelledby。id は useId で作る）。

export type PanelProps = {
  /** 見出しの題。 */
  title: ReactNode;
  /** 題の後に置く説明（gray-500 の 12px）。 */
  note?: ReactNode;
  /** 説明の後に置くもの（操作、印など）。右端に寄せるなら、置くものに ml-auto を付ける。 */
  actions?: ReactNode;
  /** 外枠に足すクラス（高さの決め方など）。 */
  className?: string;
  /** 見出しの行に足すクラス（並べ方、間隔の上書き）。 */
  headerClassName?: string;
  /** 見出しの行の下に置く中身。 */
  children: ReactNode;
};

export function Panel({ title, note, actions, className, headerClassName, children }: PanelProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={twMerge("rounded-lg border border-gray-200 bg-white", className)}>
      <div className={twMerge("flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-200 px-3.5 py-2.5", headerClassName)}>
        <h2 id={headingId} className="m-0 text-sm font-semibold text-gray-900">
          {title}
        </h2>
        {note !== undefined && <span className="text-xs text-gray-500">{note}</span>}
        {actions}
      </div>
      {children}
    </section>
  );
}
