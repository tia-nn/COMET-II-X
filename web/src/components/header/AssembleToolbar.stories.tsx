import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AssembleToolbar } from "./AssembleToolbar";

// エディタの画面のアセンブルの操作（画面のデザインの段階 4a のヘッダー）。

const meta = {
  title: "Header/AssembleToolbar",
  component: AssembleToolbar,
  args: { onAssemble: fn() },
} satisfies Meta<typeof AssembleToolbar>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ
export const Default: Story = {};
