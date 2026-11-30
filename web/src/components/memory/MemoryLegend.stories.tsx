import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryLegend } from "#/components/memory/MemoryLegend";

// メモリのパネルの右上の、強調の凡例。
const meta = {
  title: "Memory/MemoryLegend",
  component: MemoryLegend,
} satisfies Meta<typeof MemoryLegend>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
