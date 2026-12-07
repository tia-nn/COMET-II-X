import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { LinkOrderRow, UnlinkedFileRow } from "#/components/editor/LinkOrderRow";

// 画面のデザインの「コンポーネント集: エディタの画面」の「リンクの順の行」。docs/design/basic/frontend.md 3.11 節。
// 幅はデザインの 288px（の中身）に合わせる。

const meta = {
  title: "Editor/LinkOrderRow",
  component: LinkOrderRow,
  parameters: { layout: "padded" },
  args: { path: "lib/putc.cas", number: 3, base: "0038", onSelect: fn(), onMoveUp: fn(), onMoveDown: fn(), onUnlink: fn() },
  decorators: [
    (Story) => (
      <ol className="m-0 w-72 list-none rounded-md border border-gray-200 bg-white p-1.5">
        <Story />
      </ol>
    ),
  ],
} satisfies Meta<typeof LinkOrderRow>;

export default meta;

type Story = StoryObj<typeof meta>;

// 先頭: 上へは押せない（gray-300）
export const First: Story = {
  args: { path: "kernel/boot.cas", number: 1, base: "0000", first: true },
};

// 途中: 番号と先頭の番地
export const Middle: Story = {};

// 選んでいる: 地 blue-50
export const Selected: Story = {
  args: { path: "kernel/trap.cas", number: 2, base: "0021", selected: true },
};

// リンクの前（エラーがあってリンクできない）: 番地を出さない。最後の行は下へを押せない
export const LastWithoutBase: Story = {
  args: { path: "user/tick.cas", number: 5, base: null, last: true },
};

// 1 つだけ: 上へも下へも押せない
export const Only: Story = {
  args: { path: "main.cas", number: 1, base: "0000", first: true, last: true },
};

// 長いパス: … で省略し、番地とボタンは残す
export const LongPath: Story = {
  args: { path: "very/deep/folder/structure/long_file_name.cas", number: 12, base: "0F3C" },
};

// リンクしないファイルの行: パス（gray-500）と「加える」
export const Unlinked: Story = {
  render: () => <UnlinkedFileRow path="lib/wait.cas" onLink={fn()} />,
};

// リンクしないファイルの長いパス
export const UnlinkedLongPath: Story = {
  render: () => <UnlinkedFileRow path="very/deep/folder/structure/long_file_name.cas" onLink={fn()} />,
};
