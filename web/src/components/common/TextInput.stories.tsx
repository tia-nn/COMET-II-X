import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { TextInput } from "#/components/common/TextInput";

// 画面のデザインの「コンポーネント集」の「入力と表示の欄」の番地の欄に合わせる。
// 誤りの見た目は docs/design/basic/frontend.md 2.3 節。

const meta = {
  title: "Common/TextInput",
  component: TextInput,
  args: { label: "番地", value: "0000", onChange: fn(), mono: true, className: "w-16", spellCheck: false },
} satisfies Meta<typeof TextInput>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: 番地 0000
export const Address: Story = {};

// 16 進 4 桁として読めない値
export const Invalid: Story = {
  args: { value: "12G4", invalid: true },
};

// 5 桁は 4 桁を超えるので読めない
export const TooLong: Story = {
  args: { value: "10000", invalid: true },
};

// 打つと、16 進 4 桁として読めるかどうかで誤りの見た目が変わる。
// 読めるかどうかの判定は story の中の仮のもので、部品は判定しない。
export const Interactive: Story = {
  render: (args) => {
    const [value, setValue] = useState("0000");
    return (
      <TextInput
        {...args}
        value={value}
        invalid={!/^[0-9A-Fa-f]{1,4}$/.test(value)}
        onChange={(v) => {
          setValue(v);
          args.onChange(v);
        }}
      />
    );
  },
};

// 等幅でない書体の欄
export const Sans: Story = {
  args: { label: "名前", value: "add.mem", mono: false, className: "w-40" },
};
