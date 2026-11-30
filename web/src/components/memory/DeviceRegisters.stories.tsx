import type { Meta, StoryObj } from "@storybook/react-vite";
import { DeviceRegisters } from "#/components/memory/DeviceRegisters";

// 画面のデザインの「値の一覧（スタック、装置レジスタ）」の装置レジスタ。
const meta = {
  title: "Memory/DeviceRegisters",
  component: DeviceRegisters,
  args: { devices: [{ address: 0xff01, value: 0, note: "電源。書くと電源オフ" }] },
} satisfies Meta<typeof DeviceRegisters>;

export default meta;

type Story = StoryObj<typeof meta>;

// 段階 1: 電源だけ。読むと 0
export const Default: Story = {};

// 複数の装置（コンポーネント集と同じく、段階 3 のタイマーを並べた形）
export const Several: Story = {
  args: {
    devices: [
      { address: 0xff00, value: 0, note: "タイマー" },
      { address: 0xff01, value: 0, note: "電源。書くと電源オフ" },
    ],
  },
};
