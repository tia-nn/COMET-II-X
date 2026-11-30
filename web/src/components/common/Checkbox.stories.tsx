import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { Checkbox } from "#/components/common/Checkbox";

// 画面のデザインの「コンポーネント集」の「入力と表示の欄」のチェックと、
// 段階 3 のディスプレイの見出しの「桁と行の目盛りを出す」に合わせる。

const meta = {
  title: "Common/Checkbox",
  component: Checkbox,
  args: { label: "桁と行の目盛りを出す", checked: false, onChange: fn() },
} satisfies Meta<typeof Checkbox>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: 入っていない
export const Unchecked: Story = {};

export const Checked: Story = {
  args: { checked: true },
};

// 押すと入り切りが変わる
export const Interactive: Story = {
  render: (args) => {
    const [checked, setChecked] = useState(false);
    return (
      <Checkbox
        {...args}
        checked={checked}
        onChange={(v) => {
          setChecked(v);
          args.onChange(v);
        }}
      />
    );
  },
};
