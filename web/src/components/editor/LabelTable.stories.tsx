import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { LabelTable } from "#/components/editor/LabelTable";
import { labelRows } from "#/editor/labelTable";
import { TICK_BUILD } from "#/stories/tickProgram";

// 画面のデザインの「コンポーネント集: エディタの画面」の「ラベルの表」と、段階 4a の「ラベル」の表。
// docs/design/basic/frontend.md 3.6 節。行を押すと onGoTo に定義の行を渡す。

const meta = {
  title: "Editor/LabelTable",
  component: LabelTable,
  parameters: { layout: "padded" },
  args: { rows: [], onGoTo: fn() },
  decorators: [
    (Story) => (
      <div className="w-90 rounded-lg border border-gray-200 bg-white">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LabelTable>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインの段階 4a: tick.cas の 10 個のラベル。入口名 TICK だけに補足
export const Tick: Story = {
  args: { rows: labelRows(TICK_BUILD.labels) },
};

// コンポーネント集の 2 行
export const TwoRows: Story = {
  args: {
    rows: [
      { name: "TICK", address: "0010", line: 2, note: "入口名。実行開始" },
      { name: "LOOP", address: "0020", line: 8, note: "" },
    ],
  },
};

// 多いとき: 表の中でスクロールする（高さの上限 320px）
export const Many: Story = {
  args: {
    rows: Array.from({ length: 40 }, (_, i) => ({
      name: `L${String(i).padStart(3, "0")}`,
      address: (0x10 + i * 4).toString(16).toUpperCase().padStart(4, "0"),
      line: i * 2 + 3,
      note: "",
    })),
  },
};

// 長い名前（ラベルは 8 文字まで）と、別のプログラムの入口名
export const LongNames: Story = {
  args: {
    rows: [
      { name: "MAIN", address: "0010", line: 1, note: "入口名。実行開始" },
      { name: "ABCDEFGH", address: "0010", line: 3, note: "" },
      { name: "SUB", address: "0040", line: 20, note: "入口名。実行開始" },
    ],
  },
};
