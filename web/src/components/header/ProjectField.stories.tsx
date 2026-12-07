import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ProjectField } from "#/components/header/ProjectField";

// プロジェクトの欄（画面のデザインの「コンポーネント集: エディタの画面」の「プロジェクトの欄」）。
// docs/design/basic/frontend.md 3.2 節。未保存の印は出さないので、その状態の story は置かない。
// 名前を押すと入力欄になる。Enter かフォーカスを外すと onRename、Esc で元に戻す。

const meta = {
  title: "Header/ProjectField",
  component: ProjectField,
  args: { name: "kernel", onNew: fn(), onOpen: fn(), onSave: fn(), onRename: fn() },
} satisfies Meta<typeof ProjectField>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインの「普通」
export const Normal: Story = {};

// デザインの「長い名前」: 収まらない分は … で省略し、ホバーで全部を出す
export const LongName: Story = {
  args: { name: "interrupt-timer-and-display" },
};

// 開いた直後（新規と同じプロジェクト）
export const Untitled: Story = {
  args: { name: "untitled" },
};
