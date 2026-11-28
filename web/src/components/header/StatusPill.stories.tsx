import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusPill } from "./StatusPill";

// 画面のデザインの「状態表示のバリエーション」のうち、段階 1 に出るもの。

const meta = {
  title: "Header/StatusPill",
  component: StatusPill,
  args: { status: { kind: "paused" } },
} satisfies Meta<typeof StatusPill>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Paused: Story = {};

export const Running: Story = {
  args: { status: { kind: "running" } },
};

export const Breakpoint: Story = {
  args: { status: { kind: "breakpoint" } },
};

// 終了コード 0（テストなら成功）
export const PowerOffSuccess: Story = {
  args: { status: { kind: "powerOff", exitCode: 0 } },
};

// 0 以外の終了コード（テストなら 3 番の検査が失敗）
export const PowerOffFailure: Story = {
  args: { status: { kind: "powerOff", exitCode: 3 } },
};

export const Illegal: Story = {
  args: { status: { kind: "illegal" } },
};
