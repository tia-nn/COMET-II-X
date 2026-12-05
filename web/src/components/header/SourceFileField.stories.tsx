import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { SourceFileField } from "#/components/header/SourceFileField";

// ソースのファイルの欄（画面のデザインの「コンポーネント集: エディタの画面」の 3 つの状態）。

const meta = {
  title: "Header/SourceFileField",
  component: SourceFileField,
  args: { fileName: "tick.cas", onNew: fn(), onOpen: fn(), onSave: fn() },
} satisfies Meta<typeof SourceFileField>;

export default meta;

type Story = StoryObj<typeof meta>;

// 保存済み: 名前だけ
export const Saved: Story = {};

// 未保存: 名前の右にオレンジの点と「未保存」
export const Dirty: Story = {
  args: { dirty: true },
};

// 長い名前: 収まらない分は … で省略し、未保存の印は省略しない
export const LongName: Story = {
  args: { fileName: "interrupt-timer-and-display.cas", dirty: true },
};

// 名前を書き換えられる（エディタの画面のヘッダー）: 押すと入力欄。Enter かフォーカスを外すと onRename、Esc で元に戻す
export const Renamable: Story = {
  args: { onRename: fn() },
};

// 書き換えられる、長い名前と未保存の印
export const RenamableLongName: Story = {
  args: { onRename: fn(), fileName: "interrupt-timer-and-display.cas", dirty: true },
};

// まだ名前がない
export const NoFile: Story = {
  args: { fileName: undefined },
};
