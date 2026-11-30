import type { Meta, StoryObj } from "@storybook/react-vite";
import { InstructionCount } from "#/components/header/InstructionCount";

const meta = {
  title: "Header/InstructionCount",
  component: InstructionCount,
  args: { count: 5 },
} satisfies Meta<typeof InstructionCount>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: 5
export const Default: Story = {};

// リセットの直後
export const Zero: Story = {
  args: { count: 0 },
};

// 3 桁ごとにコンマで区切る
export const Large: Story = {
  args: { count: 12480 },
};

export const VeryLarge: Story = {
  args: { count: 1234567890 },
};
