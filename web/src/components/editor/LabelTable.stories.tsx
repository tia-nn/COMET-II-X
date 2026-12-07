import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { LabelTable } from "#/components/editor/LabelTable";
import { labelGroups } from "#/editor/labelTable";
import { KERNEL_BUILD } from "#/stories/kernelProject";
import { TICK_BUILD } from "#/stories/tickProgram";

// 画面のデザインの「コンポーネント集: エディタの画面」の「ラベルの表」と、段階 4b の「ラベル」の表。
// docs/design/basic/frontend.md 3.6 節。プログラムごとに見出しと表を置く。行を押すと onGoTo に定義の行を渡す。

const meta = {
  title: "Editor/LabelTable",
  component: LabelTable,
  parameters: { layout: "padded" },
  args: { groups: [], onGoTo: fn() },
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

// デザインの段階 4b: 5 つのプログラム。最初の入口名に「入口名。実行開始」、ほかの入口名に「入口名」、GLOBAL に「公開」
export const Kernel: Story = {
  args: { groups: labelGroups(KERNEL_BUILD.programs, KERNEL_BUILD.labels) },
};

// プログラムが 1 つ（tick.cas の 10 個のラベル）
export const OneProgram: Story = {
  args: { groups: labelGroups(TICK_BUILD.programs, TICK_BUILD.labels) },
};

// コンポーネント集の 2 行
export const TwoRows: Story = {
  args: {
    groups: [
      {
        program: "TICK",
        file: "tick.cas",
        rows: [
          { name: "TICK", file: "tick.cas", address: "0010", line: 2, note: "入口名。実行開始" },
          { name: "LOOP", file: "tick.cas", address: "0020", line: 8, note: "" },
        ],
      },
    ],
  },
};

// 多いとき: 表の中でスクロールする（高さの上限 320px）。見出しの行も一緒に流れる
export const Many: Story = {
  args: {
    groups: ["MAIN", "SUB"].map((program, p) => ({
      program,
      file: p === 0 ? "main.cas" : "lib/sub.cas",
      rows: Array.from({ length: 20 }, (_, i) => ({
        name: i === 0 ? program : `L${String(i).padStart(3, "0")}`,
        file: p === 0 ? "main.cas" : "lib/sub.cas",
        address: (0x10 + p * 0x100 + i * 4).toString(16).toUpperCase().padStart(4, "0"),
        line: i * 2 + 2,
        note: i === 0 ? (p === 0 ? "入口名。実行開始" : "入口名") : "",
      })),
    })),
  },
};

// 長い名前（ラベルは 8 文字まで）と、長いパス（見出しのパスは … で省略する）
export const LongNames: Story = {
  args: {
    groups: [
      {
        program: "ABCDEFGH",
        file: "very/deep/folder/structure/with/a/long/name.cas",
        rows: [
          { name: "ABCDEFGH", file: "very/deep/folder/structure/with/a/long/name.cas", address: "0010", line: 1, note: "入口名。実行開始" },
          { name: "PUBLIC01", file: "very/deep/folder/structure/with/a/long/name.cas", address: "0012", line: 3, note: "公開" },
        ],
      },
    ],
  },
};
