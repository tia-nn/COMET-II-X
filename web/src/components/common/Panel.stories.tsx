import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "#/components/common/Button";
import { Panel } from "#/components/common/Panel";

// パネルの外枠。画面のデザインの段階 3 と段階 4a の各パネルの見出しの行の並べ方に合わせる。
// 中身は作り物の文だけにして、外枠と見出しの行を見せる。

const meta = {
  title: "Common/Panel",
  component: Panel,
  args: {
    title: "トレース",
    children: <p className="m-0 px-3.5 py-3 text-sm text-gray-400">パネルの中身</p>,
  },
  decorators: [
    (Story) => (
      <div className="max-w-140">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Panel>;

export default meta;

type Story = StoryObj<typeof meta>;

// 題だけ
export const TitleOnly: Story = {};

// トレースのパネル: 説明を題のすぐ後に置く
export const WithNote: Story = {
  args: { note: "新しい行が下。各行は命令が完了した後の状態" },
};

// レジスタのパネルとイメージのパネル: 説明を右端に寄せる
export const NoteAtRight: Story = {
  args: { title: "レジスタ", note: "16 進 / 符号付き 10 進", headerClassName: "flex-nowrap justify-between" },
};

// メモリのパネルとソースのパネル: 題の後に操作を並べ、一部を右端に寄せる
export const WithActions: Story = {
  args: {
    title: "メモリ",
    headerClassName: "gap-x-3",
    actions: (
      <>
        <Button size="small">PR へ</Button>
        <Button size="small">SP へ</Button>
        <span className="ml-auto text-xs text-gray-500">右端</span>
      </>
    ),
  },
};

// 幅が足りないと、見出しの行は折り返す
export const Narrow: Story = {
  ...WithActions,
  decorators: [
    (Story) => (
      <div className="max-w-60">
        <Story />
      </div>
    ),
  ],
};
