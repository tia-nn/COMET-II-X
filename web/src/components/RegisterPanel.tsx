import { twMerge } from "tailwind-merge";
import { useSim } from "../hooks/useSim";
import { hex, hexWord, signedDecimal } from "../sim/format";
import type { MachineView } from "../sim/SimController";
import { stateBeforeLatest } from "../sim/trace";

// レジスタのパネル（画面のデザインの段階 1 の「レジスタ」）。
// 上から PR、SP、GR0〜7 を 16 進で出し、GR には符号付き 10 進を添える。下に FR と、そのビット（PL、OF、SF、ZF）。
// その下に制御レジスタ（VTB、KSP、DSP。CPU 仕様 3.3 節）を、名前、16 進、説明の順に出す（画面のデザインの段階 2）。
// 制御レジスタも、最新のステップを実行する前の値（SimView の getControlRegistersBeforeLatest）と比べ、変わった値をアクセントカラーにする。
// focused のレジスタ（メモリのダンプが PR へ、SP へで追っているもの）の行だけ、メインカラーにする。
// フォーカスはメモリのパネルと分け合うので、上（Screen）で持ち、props で受け取る。
// 変わった値（SP、GR、FR のビット）は、最新のステップを実行する前の状態と比べてアクセントカラーにする（docs/design/frontend.md 1.4 節）。
// 前の状態は、トレースの最新の命令の行かトラップの行の、1 つ前の行から取る。トラップの行は GR を出さないので、GR はその前の命令の行から取る。
// 値は SimContext の SimView から読む。

const FLAGS = [
  { name: "PL", bit: 4 },
  { name: "OF", bit: 2 },
  { name: "SF", bit: 1 },
  { name: "ZF", bit: 0 },
] as const;

/** 出す FR のビット（PL、OF、SF、ZF）。 */
const FLAG_MASK = 0b10111;

/** 制御レジスタ（CPU 仕様 3.3 節）。説明は画面のデザインの段階 2 のまま。 */
const CONTROL_REGISTERS = [
  { name: "VTB", read: (machine: MachineView) => machine.getVTB(), key: "vtb", note: "ベクタ表の先頭" },
  { name: "KSP", read: (machine: MachineView) => machine.getKSP(), key: "ksp", note: "ユーザーからのトラップで SP に入れる" },
  { name: "DSP", read: (machine: MachineView) => machine.getDSP(), key: "dsp", note: "ダブルフォルトで SP に入れる" },
] as const;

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
  // 最新のステップを実行する前の値。なければ何も強調しない。GR が分からなければ GR だけ強調しない
  const previous = stateBeforeLatest(view.getTrace());
  const previousGR = previous?.gr;

  const rows: Row[] = [
    { name: "PR", value: machine.getPR(), kind: "pr", changed: false },
    { name: "SP", value: SP, kind: "sp", changed: previous !== undefined && previous.sp !== SP },
    ...GR.map((value, i): Row => ({ name: `GR${i}`, value, kind: "gr", changed: previousGR !== undefined && previousGR[i] !== value })),
  ];
  const previousControl = view.getControlRegistersBeforeLatest();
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
          <div className="grid grid-cols-4 gap-1.5">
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

        <div className="mx-2 mt-3 border-t border-gray-200 pt-3">
          <div className="mb-1.5 text-xs font-semibold text-gray-900">制御レジスタ</div>
          {CONTROL_REGISTERS.map((register) => {
            const value = register.read(machine);
            const changed = previousControl !== undefined && previousControl[register.key] !== value;
            return (
              <div key={register.name} className="grid grid-cols-[48px_56px_1fr] items-baseline gap-2 py-1">
                <span className="font-mono text-sm font-semibold text-gray-700">{register.name}</span>
                <span className={twMerge("font-mono text-base font-medium text-gray-900", changed && "text-orange-700")}>{hexWord(value)}</span>
                <span className="text-xs text-gray-500">{register.note}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
