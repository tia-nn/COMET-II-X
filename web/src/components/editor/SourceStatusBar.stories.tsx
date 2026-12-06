import type { Meta, StoryObj } from "@storybook/react-vite";
import { SourceStatusBar } from "#/components/editor/SourceStatusBar";

// 画面のデザインの「コンポーネント集: エディタの画面」の「状態の行」。docs/design/basic/frontend.md 3.5 節。

const meta = {
  title: "Editor/SourceStatusBar",
  component: SourceStatusBar,
} satisfies Meta<typeof SourceStatusBar>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: 8 行 21 桁、27 行
export const Default: Story = {
  args: { line: 8, column: 21, lines: 27 },
};

// 開いた直後の空のソース
export const Empty: Story = {
  args: { line: 1, column: 1, lines: 1 },
};
