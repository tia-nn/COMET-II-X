import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import type { SourceEditorHandle } from "#/components/editor/SourceEditor";
import { SourcePanel } from "#/components/editor/SourcePanel";
import { EditorContext } from "#/hooks/useEditor";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { TICK_BUILD, TICK_BUILD_WITH_ERRORS, TICK_FILE_NAME, TICK_SOURCE, TICK_SOURCE_WITH_ERRORS } from "#/stories/tickProgram";

// 画面のデザインの段階 4a の「ソース」（エラーあり、アセンブル済み）。docs/design/basic/frontend.md 3.5 節。
// 作り物の EditorView で描く（7.2 節）。書き換えは記録するだけなので、アセンブルし直さない（印は前の結果のものを写す）。
// 高さは置いた場所に合わせるので、画面に近い高さの箱に入れる。
type Args = { editor: FakeEditorState };

function Panel({ editor }: Args) {
  const ref = useRef<SourceEditorHandle>(null);
  return (
    <EditorContext value={fakeEditor(editor)}>
      <div className="flex h-200 flex-col">
        <SourcePanel editorRef={ref} />
      </div>
    </EditorContext>
  );
}

const meta = {
  title: "Editor/SourcePanel",
  parameters: { layout: "padded" },
  args: { editor: {} },
  render: (args) => <Panel {...args} />,
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインのエラーあり: 8 行の #A と 22 行の ld に波線と理由。番地の列は消える。問題を押すとその行と桁へ移る
export const WithErrors: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE_WITH_ERRORS, build: TICK_BUILD_WITH_ERRORS } },
};

// デザインのアセンブル済み: 番地の列と「アセンブル済み · N ワード」。問題はありません
export const Assembled: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE, build: TICK_BUILD } },
};

// 開いた直後: 空のソース。行のないエラー（START がない）は、位置を出さず押せない
export const Empty: Story = {};

// 1 行に 2 つのエラー: 最初の理由と「ほか N 件」。桁が 0 のエラーは波線を引かず、一覧の位置は `名前:行`
export const SeveralOnOneLine: Story = {
  args: {
    editor: {
      fileName: TICK_FILE_NAME,
      source: TICK_SOURCE_WITH_ERRORS,
      build: {
        ...TICK_BUILD_WITH_ERRORS,
        errors: [
          { file: TICK_FILE_NAME, line: 8, column: 15, message: "例: 1 つ目の誤り" },
          { file: TICK_FILE_NAME, line: 8, column: 19, message: "16 進定数は # の後に 4 桁ちょうどで書く（#A）" },
          { file: TICK_FILE_NAME, line: 27, column: 0, message: "例: 桁の分からない誤り" },
        ],
      },
    },
  },
};

// 問題が多いとき: 一覧の中でスクロールする
export const ManyProblems: Story = {
  args: {
    editor: {
      fileName: TICK_FILE_NAME,
      source: TICK_SOURCE_WITH_ERRORS,
      build: {
        ...TICK_BUILD_WITH_ERRORS,
        errors: Array.from({ length: 26 }, (_, i) => ({ file: TICK_FILE_NAME, line: i + 2, column: 9, message: `例: ${i + 2} 行の誤り` })),
      },
    },
  },
};

// 文字の幅の違う行: 全角の注釈の後ろの桁、サロゲートペア（𠮷）の後ろの波線の位置。長い行は横にスクロールする
export const WideCharacters: Story = {
  args: {
    editor: {
      fileName: "wide.cas",
      source: [
        "; 全角の注釈と 𠮷 のあとの桁",
        "WIDE    START",
        "        DC    '𠮷野家',#ZZ                ; 𠮷 は 1 桁で、UTF-16 では 2 つ",
        "\tLAD\tGR1,#XYZ\t; タブも 1 桁",
        "        DC    '" + "とても長い文字定数".repeat(12) + "'",
        "        END",
        "",
      ].join("\n"),
      build: {
        image: null,
        labels: [],
        lines: [],
        errors: [
          { file: "wide.cas", line: 3, column: 21, message: "16 進定数は # の後に 4 桁ちょうどで書く（#ZZ）" },
          { file: "wide.cas", line: 4, column: 10, message: "16 進定数は # の後に 4 桁ちょうどで書く（#XYZ）" },
        ],
      },
    },
  },
};
