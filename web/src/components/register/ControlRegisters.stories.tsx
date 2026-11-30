import type { Meta, StoryObj } from "@storybook/react-vite";
import { ControlRegisters } from "#/components/register/ControlRegisters";

// 制御レジスタ（VTB、KSP、DSP）。説明は画面のデザインの段階 3 のまま。
const registers = (vtb: number, ksp: number, dsp: number, changed: readonly string[] = []) => [
  { name: "VTB", value: vtb, note: "ベクタ表の先頭", changed: changed.includes("VTB") },
  { name: "KSP", value: ksp, note: "ユーザーからのトラップで SP に入れる", changed: changed.includes("KSP") },
  { name: "DSP", value: dsp, note: "ダブルフォルトで SP に入れる", changed: changed.includes("DSP") },
];

const meta = {
  title: "Register/ControlRegisters",
  component: ControlRegisters,
  args: { registers: registers(0, 0, 0) },
  decorators: [
    (Story) => (
      <div className="max-w-80 px-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ControlRegisters>;

export default meta;

type Story = StoryObj<typeof meta>;

// リセットの直後。どれも 0
export const Default: Story = {};

// 値を入れた。VTB は下位 4 ビットが 0 の境界の値
export const Values: Story = {
  args: { registers: registers(0xfff0, 0xd000, 0xffff) },
};

// STC GR1,KSP の直後。KSP だけ変わった
export const KSPChanged: Story = {
  args: { registers: registers(0x0100, 0xd000, 0x0000, ["KSP"]) },
};
