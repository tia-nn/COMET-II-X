import type { Meta, StoryObj } from "@storybook/react-vite";
import { FlagRegister } from "#/components/register/FlagRegister";

// FR とそのビット（PL、IF、OF、SF、ZF）。changedBits は前の FR と今の FR の排他的論理和。
const meta = {
  title: "Register/FlagRegister",
  component: FlagRegister,
  args: { value: 0x01 },
  decorators: [
    (Story) => (
      <div className="max-w-80 px-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FlagRegister>;

export default meta;

type Story = StoryObj<typeof meta>;

// ZF だけ立っている。何も強調しない
export const Default: Story = {};

// デザインと同じ: CPA で ZF が 0 → 1
export const ZFChanged: Story = {
  args: { value: 0x01, changedBits: 0x01 },
};

// 桁あふれで OF と SF が立ち、ZF が下りた（FR 01 → 06）
export const SeveralChanged: Story = {
  args: { value: 0x06, changedBits: 0x01 ^ 0x06 },
};

// ユーザーモード（PL = 1）。トラップで PL が 1 → 0 になった
export const PLChanged: Story = {
  args: { value: 0x00, changedBits: 0x10 },
};

// デザインの段階 3 と同じ: 割り込みへの進入で IF が 1 → 0（FR 08 → 00）
export const IFChanged: Story = {
  args: { value: 0x00, changedBits: 0x08 },
};

// EI の後。IF が立っている
export const InterruptsEnabled: Story = {
  args: { value: 0x08 },
};
