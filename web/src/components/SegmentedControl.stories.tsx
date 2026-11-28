import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { SegmentedControl } from "./SegmentedControl";

// 画面のデザインの「コンポーネント集」の切り替えの段に合わせて並べる。
// ホバーと押したときは、マウスを載せて確かめる。

const traceViews = [
  { value: "table", label: "表" },
  { value: "raw", label: "そのままの行" },
] as const;

const meta = {
  title: "Components/SegmentedControl",
  component: SegmentedControl,
  args: { options: traceViews, value: "table", onChange: fn(), "aria-label": "表示の形" },
} satisfies Meta<typeof SegmentedControl>;

export default meta;

type Story = StoryObj<typeof meta>;

export const FirstSelected: Story = {};

export const SecondSelected: Story = {
  args: { value: "raw" },
};

export const Disabled: Story = {
  args: { disabled: true },
};

// 押すと選んだ側が移る
export const Interactive: Story = {
  render: (args) => {
    const [value, setValue] = useState<string>("table");
    return (
      <SegmentedControl
        {...args}
        value={value}
        onChange={(v) => {
          setValue(v);
          args.onChange(v);
        }}
      />
    );
  },
};

// 3 つ以上でも並ぶ
export const ThreeOptions: Story = {
  args: {
    options: [
      { value: "hex", label: "16 進" },
      { value: "dec", label: "10 進" },
      { value: "char", label: "文字" },
    ],
    value: "dec",
    "aria-label": "表し方",
  },
};
