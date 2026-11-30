import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ToggleButton } from "#/components/common/ToggleButton";

// 画面のデザインの「コンポーネント集」の小さいボタンの段に合わせて並べる。
// ホバーと押したときは、マウスを載せて確かめる。

const meta = {
  title: "Common/ToggleButton",
  component: ToggleButton,
  args: { onClick: fn(), children: "PR へ" },
} satisfies Meta<typeof ToggleButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Off: Story = {
  args: { children: "SP へ" },
};

export const On: Story = {
  args: { pressed: true, children: "PR へ" },
};

export const Disabled: Story = {
  args: { disabled: true, children: "SP へ" },
};

export const OnDisabled: Story = {
  args: { pressed: true, disabled: true, children: "PR へ" },
};

// メモリのダンプの移動のように並べたとき
export const MemoryJump: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5">
        <ToggleButton pressed>PR へ</ToggleButton>
        <ToggleButton>SP へ</ToggleButton>
      </div>
      <div className="flex items-center gap-1.5">
        <ToggleButton>PR へ</ToggleButton>
        <ToggleButton pressed>SP へ</ToggleButton>
      </div>
      <div className="flex items-center gap-1.5">
        <ToggleButton pressed disabled>
          PR へ
        </ToggleButton>
        <ToggleButton disabled>SP へ</ToggleButton>
      </div>
    </div>
  ),
};
