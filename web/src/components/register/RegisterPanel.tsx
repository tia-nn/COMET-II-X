import { Panel } from "#/components/common/Panel";
import { type ControlRegister, ControlRegisters } from "#/components/register/ControlRegisters";
import { FlagRegister } from "#/components/register/FlagRegister";
import { RegisterRow } from "#/components/register/RegisterRow";
import { useSim } from "#/hooks/useSim";
import type { MachineView } from "#/sim/SimController";

// レジスタのパネル（画面のデザインの段階 3 の「レジスタ」）。
// 上から PR、SP、GR0〜7（RegisterRow）、FR とそのビット（FlagRegister）、制御レジスタ（ControlRegisters）を並べる。
// このパネルが useSim で SimView につなぎ、値と強調を決めて、中の部品に props で渡す。
// focused のレジスタ（メモリのダンプが PR へ、SP へで追っているもの）の行だけ、メインカラーにする。
// フォーカスはメモリのパネルと分け合うので、上（Screen）で持ち、props で受け取る。
// 変わった値（SP、GR、FR のビット、制御レジスタ）は、最新のステップを実行する前の値
// （SimView の getRegistersBeforeLatest。docs/design/frontend.md 3.8 節）と比べてアクセントカラーにする（4.2 節）。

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
  const GR = Array.from({ length: 8 }, (_, i) => ({ name: `GR${i}`, value: machine.getGR(i) }));
  const FR = machine.getFR();

  // 最新のステップを実行する前の値。なければ何も強調しない
  const previous = view.getRegistersBeforeLatest();

  const controlRegisters: ControlRegister[] = CONTROL_REGISTERS.map((register) => {
    const value = register.read(machine);
    return {
      name: register.name,
      value,
      note: register.note,
      changed: previous !== undefined && previous[register.key] !== value,
    };
  });

  return (
    <Panel title="レジスタ" note="16 進 / 符号付き 10 進" headerClassName="flex-nowrap justify-between">
      <div className="px-1.5 pt-2 pb-3">
        {/* PR、SP と GR の間を少し空ける */}
        <div className="mb-1.5">
          <RegisterRow name="PR" value={machine.getPR()} focused={focused === "PR"} />
          <RegisterRow name="SP" value={SP} focused={focused === "SP"} changed={previous !== undefined && previous.sp !== SP} />
        </div>

        {GR.map(({ name, value }, i) => (
          <RegisterRow key={name} name={name} value={value} showDecimal changed={previous !== undefined && previous.gr[i] !== value} />
        ))}

        <div className="mx-2 mt-2.5 border-t border-gray-200 pt-3">
          <FlagRegister value={FR} changedBits={previous === undefined ? 0 : previous.fr ^ FR} />
        </div>

        <div className="mx-2 mt-3 border-t border-gray-200 pt-3">
          <ControlRegisters registers={controlRegisters} />
        </div>
      </div>
    </Panel>
  );
}
