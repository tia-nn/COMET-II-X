import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { Select } from "#/components/common/Select";

// 画面のデザインの「コンポーネント集」の「入力と表示の欄」の選ぶ欄と、ヘッダーの「速さ」に合わせる。

const speeds = [
  { value: "1", label: "1 命令/秒" },
  { value: "5", label: "5 命令/秒" },
  { value: "10", label: "10 命令/秒" },
  { value: "max", label: "最大" },
] as const;

const meta = {
  title: "Common/Select",
  component: Select,
  args: { label: "速さ", options: speeds, value: "5", onChange: fn() },
} satisfies Meta<typeof Select>;

export default meta;

type Story = StoryObj<typeof meta>;

// 速さの初めの値（5 命令/秒）を選んでいる
export const Speed: Story = {};

// いちばん長い選択肢を選んでいるときと、短いときの幅の違い
export const Max: Story = {
  args: { value: "max" },
};

// 選ぶと値が変わる
export const Interactive: Story = {
  render: (args) => {
    const [value, setValue] = useState<string>("5");
    return (
      <Select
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

// 小さい版（高さ 32px、名前と中の文字は 12px）。ソースのパネルの「タブの幅」
export const Small: Story = {
  args: {
    label: "タブの幅",
    size: "sm",
    options: [
      { value: "4", label: "4" },
      { value: "8", label: "8" },
    ],
    value: "8",
  },
};
