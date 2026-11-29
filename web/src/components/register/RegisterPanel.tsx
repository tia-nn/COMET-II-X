import { useSim } from "../../hooks/useSim";
import type { MachineView } from "../../sim/SimController";
import { stateBeforeLatest } from "../../sim/trace";
import { type ControlRegister, ControlRegisters } from "./ControlRegisters";
import { FlagRegister } from "./FlagRegister";
import { RegisterRow } from "./RegisterRow";

// レジスタのパネル（画面のデザインの段階 3 の「レジスタ」）。
// 上から PR、SP、GR0〜7（RegisterRow）、FR とそのビット（FlagRegister）、制御レジスタ（ControlRegisters）を並べる。
// このパネルが useSim で SimView につなぎ、値と強調を決めて、中の部品に props で渡す。
// focused のレジスタ（メモリのダンプが PR へ、SP へで追っているもの）の行だけ、メインカラーにする。
// フォーカスはメモリのパネルと分け合うので、上（Screen）で持ち、props で受け取る。
// 変わった値（SP、GR、FR のビット）は、最新のステップを実行する前の状態と比べてアクセントカラーにする（docs/design/frontend.md 4.2 節）。
// 前の状態は、トレースの最新の命令の行かトラップの行の、1 つ前の行から取る。トラップの行は GR を出さないので、GR はその前の命令の行から取る。
// 制御レジスタも、最新のステップを実行する前の値（SimView の getControlRegistersBeforeLatest）と比べる。

/** 制御レジスタ（CPU 仕様 3.3 節）。説明は画面のデザインの段階 3 のまま。 */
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

export function RegisterPanel({ focused }: RegisterPanelProps) {
  const { view } = useSim();
  const { machine } = view;
  const SP = machine.getSP();
  const GR = Array.from({ length: 8 }, (_, i) => machine.getGR(i));
  const FR = machine.getFR();
  // 最新のステップを実行する前の値。なければ何も強調しない。GR が分からなければ GR だけ強調しない
  const previous = stateBeforeLatest(view.getTrace());
  const previousGR = previous?.gr;
  const previousControl = view.getControlRegistersBeforeLatest();
  const controlRegisters: ControlRegister[] = CONTROL_REGISTERS.map((register) => {
    const value = register.read(machine);
    return { name: register.name, value, note: register.note, changed: previousControl !== undefined && previousControl[register.key] !== value };
  });

  return (
    <section aria-labelledby="registers-heading" className="rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-200 px-3.5 py-2.5">
        <h2 id="registers-heading" className="m-0 text-sm font-semibold text-gray-900">
          レジスタ
        </h2>
        <span className="text-xs text-gray-500">16 進 / 符号付き 10 進</span>
      </div>
      <div className="px-1.5 pt-2 pb-3">
        {/* PR、SP と GR の間を少し空ける */}
        <div className="mb-1.5">
          <RegisterRow name="PR" value={machine.getPR()} focused={focused === "PR"} />
          <RegisterRow name="SP" value={SP} focused={focused === "SP"} changed={previous !== undefined && previous.sp !== SP} />
        </div>
        {GR.map((value, i) => (
          <RegisterRow key={i} name={`GR${i}`} value={value} showDecimal changed={previousGR !== undefined && previousGR[i] !== value} />
        ))}

        <div className="mx-2 mt-2.5 border-t border-gray-200 pt-3">
          <FlagRegister value={FR} changedBits={previous === undefined ? 0 : previous.fr ^ FR} />
        </div>

        <div className="mx-2 mt-3 border-t border-gray-200 pt-3">
          <ControlRegisters registers={controlRegisters} />
        </div>
      </div>
    </section>
  );
}
