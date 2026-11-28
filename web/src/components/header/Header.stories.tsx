import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Header } from "./Header";

// 画面のデザインの段階 1 のヘッダーと、「状態表示のバリエーション」の段階 1 の状態。
// どのボタンを押せるかは docs/design/frontend.md 3.3 節に合わせて渡す。

const meta = {
  title: "Header/Header",
  component: Header,
  parameters: { layout: "fullscreen" },
  args: {
    fileName: "add.mem",
    onSelectFile: fn(),
    status: { kind: "paused" },
    executed: 5,
    speed: "1000",
    onSpeedChange: fn(),
    onReset: fn(),
    onStep: fn(),
    onRun: fn(),
    onPause: fn(),
    pauseDisabled: true,
  },
} satisfies Meta<typeof Header>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: add.mem を開いて 5 命令進めた一時停止中
export const Paused: Story = {};

// まだ何も開いていない
export const NoFile: Story = {
  args: { fileName: undefined, executed: 0 },
};

export const Running: Story = {
  args: { status: { kind: "running" }, executed: 12480, runDisabled: true, pauseDisabled: false },
};

export const Breakpoint: Story = {
  args: { status: { kind: "breakpoint" }, executed: 9 },
};

export const PowerOffSuccess: Story = {
  args: { status: { kind: "powerOff", exitCode: 0 }, executed: 8, stepDisabled: true, runDisabled: true },
};

export const PowerOffFailure: Story = {
  args: { status: { kind: "powerOff", exitCode: 3 }, executed: 41, stepDisabled: true, runDisabled: true },
};

export const Illegal: Story = {
  args: { status: { kind: "illegal" }, executed: 17, stepDisabled: true, runDisabled: true },
};

// 開けなかったファイル。メモリなどは前のまま（frontend.md 3.3 節）
export const FileInvalid: Story = {
  args: { fileName: "bad.mem", fileInvalid: true },
};
