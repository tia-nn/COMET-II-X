// レジスタのパネルに出す値と強調（docs/design/detail/frontend.md 2.4 節、basic/frontend.md 2.2 節）。React に依存しない。
// - focused のレジスタ（メモリのダンプが「PR へ」「SP へ」で追っているもの）の行だけ、メインカラーにする。
// - 変わった値（SP、GR、FR のビット、制御レジスタ）は、最新のステップを実行する前の値（SimView の getRegistersBeforeLatest。3.8 節）と比べる。
//   前の値がなければ、何も強調しない。PR は比べない。

import type { ControlRegister } from "#/components/register/ControlRegisters";
import type { SimView } from "#/sim/types";

/** フォーカスできるレジスタ（メモリのダンプの「PR へ」「SP へ」）。 */
export type FocusedRegister = "PR" | "SP";

/** 制御レジスタ（CPU 仕様 3.3 節）。説明は画面のデザインの段階 3 のまま。 */
const CONTROL_REGISTERS = [
  { name: "VTB", key: "vtb", note: "ベクタ表の先頭" },
  { name: "KSP", key: "ksp", note: "ユーザーからのトラップで SP に入れる" },
  { name: "DSP", key: "dsp", note: "ダブルフォルトで SP に入れる" },
] as const;

/** RegisterRow に渡す 1 行。 */
export type RegisterRowViewModel = { name: string; value: number; focused: boolean; changed: boolean };

export type RegisterPanelViewModel = {
  pr: RegisterRowViewModel;
  sp: RegisterRowViewModel;
  /** GR0〜7。 */
  gr: RegisterRowViewModel[];
  fr: { value: number; changedBits: number };
  control: ControlRegister[];
};

export function registerPanelViewModel(view: SimView, focused: FocusedRegister | undefined): RegisterPanelViewModel {
  const machine = view.getMachine();
  const previous = view.getRegistersBeforeLatest();
  return {
    pr: { name: "PR", value: machine.pr, focused: focused === "PR", changed: false },
    sp: { name: "SP", value: machine.sp, focused: focused === "SP", changed: previous !== undefined && previous.sp !== machine.sp },
    gr: machine.gr.map((value, i) => ({ name: `GR${i}`, value, focused: false, changed: previous !== undefined && previous.gr[i] !== value })),
    fr: { value: machine.fr, changedBits: previous === undefined ? 0 : previous.fr ^ machine.fr },
    control: CONTROL_REGISTERS.map((register) => {
      const value = machine[register.key];
      return { name: register.name, value, note: register.note, changed: previous !== undefined && previous[register.key] !== value };
    }),
  };
}
