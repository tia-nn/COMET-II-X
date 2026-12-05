import { twMerge } from "tailwind-merge";
import { hexWord } from "#/viewModel/format";

// 制御レジスタ（VTB、KSP、DSP。CPU 仕様 3.3 節）を、名前、16 進、説明の順に 1 行ずつ並べる（画面のデザインの段階 3）。
// 最新のステップで変わった値をアクセントカラーにする。

/** 制御レジスタの 1 行。 */
export type ControlRegister = { name: string; value: number; note: string; changed: boolean };

export type ControlRegistersProps = {
  registers: readonly ControlRegister[];
};

export function ControlRegisters({ registers }: ControlRegistersProps) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-semibold text-gray-900">制御レジスタ</div>
      {registers.map((register) => (
        <div key={register.name} className="grid grid-cols-[48px_56px_1fr] items-baseline gap-2 py-1">
          <span className="font-mono text-sm font-semibold text-gray-700">{register.name}</span>
          <span className={twMerge("font-mono text-base font-medium text-gray-900", register.changed && "text-orange-700")}>{hexWord(register.value)}</span>
          <span className="text-xs text-gray-500">{register.note}</span>
        </div>
      ))}
    </div>
  );
}
