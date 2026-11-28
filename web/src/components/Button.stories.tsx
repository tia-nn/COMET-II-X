import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Button } from "./Button";

// 画面のデザインの「コンポーネント集」のボタンの段に合わせて並べる。
// ホバーと押したときは、マウスを載せて確かめる。

function Icon({ d }: { d: string[] }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {d.map((p) => <path key={p} d={p} />)}
    </svg>
  );
}

const stepIcon = <Icon d={["M5 5v14", "m10 5 9 7-9 7z"]} />;
const openIcon = <Icon d={["M12 15V3", "m7 8 5-5 5 5", "M5 21h14"]} />;
const runIcon = <Icon d={["m7 4 13 8-13 8z"]} />;

const meta = {
  title: "Components/Button",
  component: Button,
  args: { onClick: fn(), children: "ステップ" },
} satisfies Meta<typeof Button>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Primary: Story = {
  args: { variant: "primary", icon: stepIcon, children: "ステップ" },
};

export const PrimaryDisabled: Story = {
  args: { variant: "primary", icon: stepIcon, children: "ステップ", disabled: true },
};

export const Normal: Story = {
  args: { variant: "normal", icon: openIcon, children: "開く" },
};

export const NormalDisabled: Story = {
  args: { variant: "normal", icon: runIcon, children: "実行", disabled: true },
};

export const WithoutIcon: Story = {
  args: { variant: "normal", children: "リセット" },
};

// ヘッダーのように並べたとき
export const Toolbar: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Button icon={openIcon}>開く</Button>
      <Button>リセット</Button>
      <Button variant="primary" icon={stepIcon}>ステップ</Button>
      <Button icon={runIcon}>実行</Button>
    </div>
  ),
};

// 電源オフなどでコアが止まったとき: ステップと実行は押せない（frontend.md 3.3 節）
export const ToolbarHalted: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Button icon={openIcon}>開く</Button>
      <Button>リセット</Button>
      <Button variant="primary" icon={stepIcon} disabled>ステップ</Button>
      <Button icon={runIcon} disabled>実行</Button>
    </div>
  ),
};
