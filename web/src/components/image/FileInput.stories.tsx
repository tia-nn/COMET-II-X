import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { LoadFromEditorIcon } from "#/components/icon/LoadFromEditorIcon";
import { FileInput } from "#/components/image/FileInput";

// 画面のデザインの「コンポーネント集」の「入力と表示の欄」のファイルに合わせる。
// 置いた場所の幅いっぱいに伸びるので、デザインの見本と同じ幅 400px の箱に入れて描く。
// 開けなかったときの見た目は docs/design/basic/frontend.md 2.5 節。

const meta = {
  title: "Image/FileInput",
  component: FileInput,
  args: { onSelect: fn() },
  decorators: [
    (Story) => (
      <div className="w-100">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FileInput>;

export default meta;

type Story = StoryObj<typeof meta>;

// まだ何も開いていない
export const Empty: Story = {};

// デザインと同じ: add.mem を開いている
export const Selected: Story = {
  args: { fileName: "add.mem" },
};

// 形式の誤りで開けなかった
export const Invalid: Story = {
  args: { fileName: "bad.mem", invalid: true },
};

// 長い名前
export const LongName: Story = {
  args: { fileName: "interrupt-timer-and-display-test.mem" },
};

// 「開く」の右に「エディタから読み込む」を置いた（イメージのパネル。docs/design/basic/frontend.md 3.4 節）
export const WithExtraButton: Story = {
  args: {
    fileName: "tick.hex",
    extraButton: { label: "エディタから読み込む", icon: <LoadFromEditorIcon />, onClick: fn() },
  },
};

// 「エディタから読み込む」を押せない（エディタのソースにエラーがあるとき。ホバーで理由を出す）
export const ExtraButtonDisabled: Story = {
  args: {
    fileName: "tick.hex",
    extraButton: {
      label: "エディタから読み込む",
      icon: <LoadFromEditorIcon />,
      onClick: fn(),
      disabled: true,
      title: "ソースにエラーがあります",
    },
  },
};

// 開けなかったときも、もう 1 つのボタンの区切りの線は orange-700 になる
export const ExtraButtonInvalid: Story = {
  args: {
    fileName: "bad.hex",
    invalid: true,
    extraButton: { label: "エディタから読み込む", icon: <LoadFromEditorIcon />, onClick: fn() },
  },
};

// 開くを押してファイルを選ぶと、その名前が出る。
// 名前が .mem で終わらなければ開けなかったものとして扱う（story の中の仮の判定。部品は判定しない）
export const Interactive: Story = {
  render: (args) => {
    const [name, setName] = useState<string | undefined>(undefined);
    return (
      <FileInput
        {...args}
        fileName={name}
        invalid={name !== undefined && !name.endsWith(".mem")}
        onSelect={(file) => {
          setName(file.name);
          args.onSelect(file);
        }}
      />
    );
  },
};
