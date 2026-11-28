import { twMerge } from "tailwind-merge";
import { useSim } from "../hooks/useSim";
import { hex, hexWord, signedDecimal } from "../sim/format";
import { latestInstructions } from "../sim/trace";

// レジスタのパネル（画面のデザインの段階 1 の「レジスタ」）。
// 上から PR、SP、GR0〜7 を 16 進で出し、GR には符号付き 10 進を添える。下に FR と、そのビット（OF、SF、ZF）。
// focused のレジスタ（メモリのダンプが PR へ、SP へで追っているもの）の行だけ、メインカラーにする。
// フォーカスはメモリのパネルと分け合うので、上（Screen）で持ち、props で受け取る。
// 変わった値（SP、GR、FR のビット）は、トレースの 1 つ前の命令の行と比べてアクセントカラーにする（docs/design/frontend.md 1.4 節）。
// 値は SimContext の SimView から読む。

const FLAGS = [
  { name: "OF", bit: 2 },
  { name: "SF", bit: 1 },
  { name: "ZF", bit: 0 },
] as const;

/** 段階 1 で出す FR のビット（OF、SF、ZF）。 */
const FLAG_MASK = 0b111;

/** フォーカスできるレジスタ（メモリのダンプの「PR へ」「SP へ」）。 */
export type FocusedRegister = "PR" | "SP";

export type RegisterPanelProps = {
  /** メインカラーにするレジスタ。なければどれもメインカラーにしない。 */
  focused?: FocusedRegister;
};

type Row = { name: string; value: number; kind: "pr" | "sp" | "gr"; changed: boolean };

export function RegisterPanel({ focused }: RegisterPanelProps) {
  const { view } = useSim();
  const { machine } = view;
  const SP = machine.getSP();
  const GR = Array.from({ length: 8 }, (_, i) => machine.getGR(i));
  const FR = machine.getFR();
  // 最新の命令の 1 つ前の命令の行が、最新の命令を実行する前の値。なければ何も強調しない
  const previous = latestInstructions(view.getTrace()).previous;

  const rows: Row[] = [
    { name: "PR", value: machine.getPR(), kind: "pr", changed: false },
    { name: "SP", value: SP, kind: "sp", changed: previous !== undefined && previous.sp !== SP },
    ...GR.map((value, i): Row => ({ name: `GR${i}`, value, kind: "gr", changed: previous !== undefined && previous.gr[i] !== value })),
  ];
  const frChanged = previous !== undefined && ((previous.fr ^ FR) & FLAG_MASK) !== 0;

  return (
    <section aria-labelledby="registers-heading" className="rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-200 px-3.5 py-2.5">
        <h2 id="registers-heading" className="m-0 text-sm font-semibold text-gray-900">
          レジスタ
        </h2>
        <span className="text-xs text-gray-500">16 進 / 符号付き 10 進</span>
      </div>
      <div className="px-1.5 pt-2 pb-3">
        {rows.map((row) => (
          <div
            key={row.name}
            className={twMerge(
              "flex items-baseline gap-2 rounded-sm px-2 py-1.5",
              row.name === focused && "bg-blue-50",
              // PR、SP と GR の間を少し空ける
              row.kind === "sp" && "mb-1.5",
            )}
          >
            <span className="w-12 shrink-0 font-mono text-sm font-semibold text-gray-700">{row.name}</span>
            <span
              className={twMerge(
                "grow font-mono text-base font-medium text-gray-900",
                row.name === focused && "text-blue-600",
                row.changed && "text-orange-700",
              )}
            >
              {hexWord(row.value)}
            </span>
            {row.kind === "gr" && <span className="text-right font-mono text-xs text-gray-500">{signedDecimal(row.value)}</span>}
          </div>
        ))}

        <div className="mx-2 mt-2.5 border-t border-gray-200 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-sm font-semibold text-gray-700">FR</span>
            <span className={twMerge("font-mono text-sm font-semibold text-gray-900", frChanged && "text-orange-700")}>{hex(FR, 2)}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {FLAGS.map((flag) => {
              const value = (FR >> flag.bit) & 1;
              const changed = previous !== undefined && ((previous.fr >> flag.bit) & 1) !== value;
              return (
                <div
                  key={flag.name}
                  className={twMerge("rounded-md border border-gray-200 bg-white py-1.5 text-center", changed && "border-orange-700 bg-orange-50")}
                >
                  <div className="font-mono text-xs text-gray-500">{flag.name}</div>
                  <div className={twMerge("font-mono text-base font-semibold text-gray-900", changed && "text-orange-700")}>{value}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
