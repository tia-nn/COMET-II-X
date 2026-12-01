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

// 電源だけ。割り込みの要求は出さない
export const Default: Story = {};

// 複数の装置（コンポーネント集と同じく、段階 3 のタイマーを並べた形）
export const SeveralDevices: Story = {
  args: {
    devices: [
      { address: 0xff00, value: 0, note: "タイマー" },
      { address: 0xff01, value: 0, note: "電源。書くと電源オフ" },
    ],
  },
};

// 段階 3: タイマーと電源、割り込みの要求
const STAGE3_DEVICES = [
  { address: 0xff00, value: 0, note: "タイマー" },
  { address: 0xff01, value: 0, note: "電源。書くと電源オフ" },
];

// 要求は出ていない
export const NoRequest: Story = {
  args: { devices: STAGE3_DEVICES, interrupts: [] },
};

// タイマーの要求が出ている（IF が 0 の間など）
export const Requested: Story = {
  args: { devices: STAGE3_DEVICES, interrupts: [{ vector: 8, name: "タイマー", requested: true }] },
};

// 最新のステップでタイマーの割り込みを受け付け、要求が下りた。行を薄くする
export const Accepted: Story = {
  args: { devices: STAGE3_DEVICES, interrupts: [{ vector: 8, name: "タイマー", requested: false }] },
};

// 外部割り込みの要求も出ている（段階 7 以降の装置を想定）
export const Several: Story = {
  args: {
    devices: STAGE3_DEVICES,
    interrupts: [
      { vector: 8, name: "タイマー", requested: false },
      { vector: 9, name: "外部割り込み", requested: true },
    ],
  },
};

// コンポーネント集と同じ: ST GR1,#FF00 でタイマーに 000A を書いた直後。書いた値を直前の書き込みの色にする
export const TimerWritten: Story = {
  args: {
    devices: [
      { address: 0xff00, value: 0x000a, note: "タイマー", written: true },
      { address: 0xff01, value: 0, note: "電源。書くと電源オフ" },
    ],
    interrupts: [],
  },
};
