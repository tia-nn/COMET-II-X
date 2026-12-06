import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Toolbar } from "#/components/header/Toolbar";

// どのボタンを押せるかは、docs/design/detail/frontend.md 3.3 節の状態に合わせて渡す。

const meta = {
  title: "Header/Toolbar",
  component: Toolbar,
  args: {
    speed: 10,
    onSpeedChange: fn(),
    onReset: fn(),
    onStep: fn(),
    onRun: fn(),
    onPause: fn(),
  },
} satisfies Meta<typeof Toolbar>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: 一時停止中。一時停止は押せない
export const Paused: Story = {
  args: { pauseDisabled: true },
};

// 実行中: 一時停止を押せる
export const Running: Story = {
  args: { runDisabled: true },
};

// コアが停止した（電源オフ、不正命令）: ステップと実行を押せない
export const Halted: Story = {
  args: { stepDisabled: true, runDisabled: true, pauseDisabled: true },
};
