import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ProblemList } from "#/components/editor/ProblemList";
import type { Casl2xError } from "#/core/index";

// 画面のデザインの「コンポーネント集: エディタの画面」の「問題の一覧」と、段階 4b の「問題」。docs/design/basic/frontend.md 3.5 節。

const WORDS: Record<number, string> = { 8: "LAD", 22: "ld" };

const meta = {
  title: "Editor/ProblemList",
  component: ProblemList,
  args: {
    errors: [],
    selected: "tick.cas",
    cursorLine: 1,
    instructionAt: (_file: string, line: number) => WORDS[line] ?? "",
    onGoTo: fn(),
  },
} satisfies Meta<typeof ProblemList>;

export default meta;

type Story = StoryObj<typeof meta>;

const TICK_ERRORS: Casl2xError[] = [
  { file: "tick.cas", line: 8, column: 19, message: "16 進定数は # の後に 4 桁ちょうどで書く（#A）", stage: "assemble" },
  { file: "tick.cas", line: 22, column: 9, message: "命令コードは英大文字で書く（ld）", stage: "assemble" },
];

// デザインと同じ: カーソルが 8 行にあり、その行の問題は red-50 の地
export const WithErrors: Story = {
  args: { errors: TICK_ERRORS, cursorLine: 8 },
};

// カーソルがどの問題の行にもない
export const CursorElsewhere: Story = {
  args: { errors: TICK_ERRORS, cursorLine: 3 },
};

// 問題なし: 件数は gray-100 / gray-500 の 0、「問題はありません。」
export const NoProblems: Story = {};

// 行のないエラーは位置を出さず押せない。桁が 0 のエラーは `名前:行`
export const WithoutPosition: Story = {
  args: {
    errors: [
      { file: "untitled.cas", line: 0, column: 0, message: "START がありません", stage: "link" },
      { file: "tick.cas", line: 22, column: 0, message: "命令コードは英大文字で書く（ld）", stage: "assemble" },
    ],
  },
};

// すべてのファイル: リンクの結果のエラー（リンクの印付き）の後に、リンクしないファイルのエラー。
// 選んでいるファイル（kernel/trap.cas）のカーソルの行の問題だけ red-50 の地
export const SeveralFiles: Story = {
  args: {
    selected: "kernel/trap.cas",
    cursorLine: 10,
    errors: [
      { file: "kernel/trap.cas", line: 10, column: 15, message: "16 進定数は # の後に 4 桁ちょうど", stage: "assemble" },
      { file: "user/tick.cas", line: 4, column: 15, message: "PUTC は定義されていない", stage: "link" },
      { file: "lib/old.cas", line: 10, column: 9, message: "命令コードは英大文字で書く（ld）", stage: "assemble" },
    ],
  },
};

// 長い名前と長い理由: 位置の欄は 176px までで … で省略し、理由は折り返す
export const LongText: Story = {
  args: {
    errors: [
      {
        file: "kernel/drivers/a-very-long-source-file-name.cas",
        line: 1234,
        column: 56,
        message: "とても長い理由の例。".repeat(8),
        stage: "assemble",
      },
    ],
  },
};
