import { Panel } from "#/components/common/Panel";
import { ControlRegisters } from "#/components/register/ControlRegisters";
import { FlagRegister } from "#/components/register/FlagRegister";
import { RegisterRow } from "#/components/register/RegisterRow";
import { useSim } from "#/hooks/useSim";
import { type FocusedRegister, registerPanelViewModel } from "#/viewModel/registerPanel";

// レジスタのパネル（画面のデザインの段階 3 の「レジスタ」）。
// 上から PR、SP、GR0〜7（RegisterRow）、FR とそのビット（FlagRegister）、制御レジスタ（ControlRegisters）を並べる。
// このパネルが useSim で SimView につなぎ、値と強調（viewModel/registerPanel.ts で決める）を中の部品に props で渡す。
// フォーカスはメモリのパネルと分け合うので、上（Screen）で持ち、props で受け取る。

export type { FocusedRegister };

export type RegisterPanelProps = {
  /** メインカラーにするレジスタ。なければどれもメインカラーにしない。 */
  focused?: FocusedRegister;
};

export function RegisterPanel({ focused }: RegisterPanelProps) {
  const { view } = useSim();
  const vm = registerPanelViewModel(view, focused);
  return (
    <Panel title="レジスタ" note="16 進 / 符号付き 10 進" headerClassName="flex-nowrap justify-between">
      <div className="px-1.5 pt-2 pb-3">
        {/* PR、SP と GR の間を少し空ける */}
        <div className="mb-1.5">
          <RegisterRow {...vm.pr} />
          <RegisterRow {...vm.sp} />
        </div>

        {vm.gr.map((register) => (
          <RegisterRow key={register.name} {...register} showDecimal />
        ))}

        <div className="mx-2 mt-2.5 border-t border-gray-200 pt-3">
          <FlagRegister value={vm.fr.value} changedBits={vm.fr.changedBits} />
        </div>

        <div className="mx-2 mt-3 border-t border-gray-200 pt-3">
          <ControlRegisters registers={vm.control} />
        </div>
      </div>
    </Panel>
  );
}
