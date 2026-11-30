import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ScreenTabs } from "#/components/header/ScreenTabs";

// 画面の切り替え（画面のデザインの「コンポーネント集: エディタの画面」のヘッダー）。

const meta = {
  title: "Header/ScreenTabs",
  component: ScreenTabs,
  args: { mode: "editor", onChange: fn() },
} satisfies Meta<typeof ScreenTabs>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: エディタを選んでいる
export const Editor: Story = {};

export const Run: Story = {
  args: { mode: "run" },
};
