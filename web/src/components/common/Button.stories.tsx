import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Button } from "#/components/common/Button";
import { OpenIcon } from "#/components/icon/OpenIcon";
import { RunIcon } from "#/components/icon/RunIcon";
import { StepIcon } from "#/components/icon/StepIcon";

// 画面のデザインの「コンポーネント集」のボタンの段に合わせて並べる。
// ホバーと押したときは、マウスを載せて確かめる。

const stepIcon = <StepIcon />;
const openIcon = <OpenIcon />;
const runIcon = <RunIcon />;

const meta = {
  title: "Common/Button",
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

// 小さいボタン（高さ 32px）。メモリのパネルの「VTB へ」。選んでいない ToggleButton と同じ見た目
export const Small: Story = {
  args: { size: "small", children: "VTB へ" },
};

// ヘッダーのように並べたとき
export const Toolbar: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Button icon={openIcon}>開く</Button>
      <Button>リセット</Button>
      <Button variant="primary" icon={stepIcon}>
        ステップ
      </Button>
      <Button icon={runIcon}>実行</Button>
    </div>
  ),
};

// 電源オフなどでコアが止まったとき: ステップと実行は押せない（detail/frontend.md 3.3 節）
export const ToolbarHalted: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Button icon={openIcon}>開く</Button>
      <Button>リセット</Button>
      <Button variant="primary" icon={stepIcon} disabled>
        ステップ
      </Button>
      <Button icon={runIcon} disabled>
        実行
      </Button>
    </div>
  ),
};
