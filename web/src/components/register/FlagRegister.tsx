import { twMerge } from "tailwind-merge";
import { hex } from "#/viewModel/format";

// FR と、そのビット（PL、IF、OF、SF、ZF）。FR は 16 進 2 桁で出し、ビットは 5 つの枠に並べる。
// 最新のステップで変わったビットの枠と値をアクセントカラーにし、どれかが変わったら FR の値もアクセントカラーにする。

const FLAGS = [
  { name: "PL", bit: 4 },
  { name: "IF", bit: 3 },
  { name: "OF", bit: 2 },
  { name: "SF", bit: 1 },
  { name: "ZF", bit: 0 },
] as const;

/** 出す FR のビット（PL、IF、OF、SF、ZF）。 */
const FLAG_MASK = 0b11111;

export type FlagRegisterProps = {
  value: number;
  /** 最新のステップで変わったビット（前の FR と今の FR の排他的論理和）。0 なら何も強調しない。 */
  changedBits?: number;
};

export function FlagRegister({ value, changedBits = 0 }: FlagRegisterProps) {
  const frChanged = (changedBits & FLAG_MASK) !== 0;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-sm font-semibold text-gray-700">FR</span>
        <span className={twMerge("font-mono text-sm font-semibold text-gray-900", frChanged && "text-orange-700")}>{hex(value, 2)}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {FLAGS.map((flag) => {
          const bit = (value >> flag.bit) & 1;
          const changed = ((changedBits >> flag.bit) & 1) !== 0;
          return (
            <div
              key={flag.name}
              className={twMerge("rounded-md border border-gray-200 bg-white py-1.5 text-center", changed && "border-orange-700 bg-orange-50")}
            >
              <div className="font-mono text-xs text-gray-500">{flag.name}</div>
              <div className={twMerge("font-mono text-base font-semibold text-gray-900", changed && "text-orange-700")}>{bit}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
