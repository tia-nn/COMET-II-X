import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusPill } from "#/components/header/StatusPill";

// 画面のデザインの「状態表示のバリエーション」のうち、段階 3 までに出るもの（basic/frontend.md 2.1 節）。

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

// 段階 3: HLT で割り込みを待っている。点は実行中と同じ輪付き
export const Waiting: Story = {
  args: { status: { kind: "waiting" } },
};

// 段階 3: IF が 0 のまま HLT した
export const Deadlock: Story = {
  args: { status: { kind: "deadlock" } },
};
