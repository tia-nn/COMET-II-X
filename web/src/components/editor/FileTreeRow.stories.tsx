import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { FileTreeRow } from "#/components/editor/FileTreeRow";

// 画面のデザインの「コンポーネント集: エディタの画面」の「ファイルのツリーの行」。docs/design/basic/frontend.md 3.10 節。
// 行は ul の中に置く。幅はツリーのパネルに近い 300px。
// 名前の変更と削除のアイコンは、選んでいる行と、マウスを載せた行、行の中にフォーカスがある行だけに出る。

const meta = {
  title: "Editor/FileTreeRow",
  component: FileTreeRow,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <ul className="m-0 w-75 list-none border border-gray-200 bg-white p-1.5">
        <Story />
      </ul>
    ),
  ],
  args: {
    row: { kind: "file", path: "kernel/boot.cas", name: "boot.cas", depth: 1 },
    onPress: fn(),
    onStartRename: fn(),
    onRename: fn(),
    onCancelRename: fn(),
    onRemove: fn(),
  },
} satisfies Meta<typeof FileTreeRow>;

export default meta;

type Story = StoryObj<typeof meta>;

// フォルダの中のファイル（1 段下げる）。マウスを載せると地が gray-50 になり、アイコンが出る
export const File: Story = {};

// 選んでいる: 地 blue-50、名前とアイコンは blue-800 の太字。アイコンはいつも出す
export const Selected: Story = {
  args: { selected: true },
};

// エラーのあるファイル: 右端にエラーの数（読み上げは「エラー 1 件」）
export const WithErrors: Story = {
  args: { row: { kind: "file", path: "kernel/trap.cas", name: "trap.cas", depth: 1 }, errorCount: 1 },
};

// 選んでいて、エラーもある
export const SelectedWithErrors: Story = {
  args: { row: { kind: "file", path: "kernel/trap.cas", name: "trap.cas", depth: 1 }, selected: true, errorCount: 12 },
};

// リンクしないファイル: 名前を gray-500 にし、「リンクしない」
export const Unlinked: Story = {
  args: { row: { kind: "file", path: "lib/old.cas", name: "old.cas", depth: 1 }, unlinked: true },
};

// リンクしないファイルにエラーがあるとき
export const UnlinkedWithErrors: Story = {
  args: { row: { kind: "file", path: "lib/old.cas", name: "old.cas", depth: 1 }, unlinked: true, errorCount: 2 },
};

// 開いたフォルダ: 矢印を 90° 回す（aria-expanded）
export const FolderOpen: Story = {
  args: { row: { kind: "folder", path: "kernel", name: "kernel", depth: 0, expanded: true } },
};

// 閉じたフォルダ
export const FolderClosed: Story = {
  args: { row: { kind: "folder", path: "kernel", name: "kernel", depth: 0, expanded: false } },
};

// 深い段（3 段目）
export const Deep: Story = {
  args: { row: { kind: "file", path: "a/b/c/deep.cas", name: "deep.cas", depth: 3 } },
};

// 名前の変更中（ファイル）: 頭からのパスを出し、拡張子の前までを選んでおく。Enter か外れたフォーカスで決め、Esc で戻す
export const Renaming: Story = {
  args: { selected: true, renaming: true },
};

// 名前の変更中（フォルダ）: 全体を選んでおく
export const RenamingFolder: Story = {
  args: { row: { kind: "folder", path: "kernel/drivers", name: "drivers", depth: 1, expanded: true }, renaming: true },
};

// 長い名前は … で省略する
export const LongName: Story = {
  args: {
    row: { kind: "file", path: "kernel/interrupt-timer-and-display-driver.cas", name: "interrupt-timer-and-display-driver.cas", depth: 1 },
    unlinked: true,
    errorCount: 3,
  },
};
