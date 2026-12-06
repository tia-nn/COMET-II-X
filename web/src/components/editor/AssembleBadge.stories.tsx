import type { Meta, StoryObj } from "@storybook/react-vite";
import { AssembleBadge } from "#/components/editor/AssembleBadge";

// 画面のデザインの「コンポーネント集: エディタの画面」の「アセンブルの結果の印」。docs/design/basic/frontend.md 3.5 節。

const meta = {
  title: "Editor/AssembleBadge",
  component: AssembleBadge,
} satisfies Meta<typeof AssembleBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

// エラーあり: red-50 の地、red-600 の点、red-800 の文字
export const Errors: Story = {
  args: { status: { kind: "error", count: 2 } },
};

// アセンブル済み: blue-50 の地、blue-600 の点、blue-900 の文字。ワード数は等幅
export const Assembled: Story = {
  args: { status: { kind: "ok", words: 99 } },
};

// 桁の多いワード数
export const ManyWords: Story = {
  args: { status: { kind: "ok", words: 65536 } },
};
