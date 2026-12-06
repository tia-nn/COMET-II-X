import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import { LabelPanel } from "#/components/editor/LabelPanel";
import type { SourceEditorHandle } from "#/components/editor/SourceEditor";
import { EditorContext } from "#/hooks/useEditor";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { TICK_BUILD, TICK_BUILD_WITH_ERRORS, TICK_FILE_NAME } from "#/stories/tickProgram";

// 画面のデザインの段階 4a の「ラベル」（エラーあり、アセンブル済み）。docs/design/basic/frontend.md 3.6 節。
// 作り物の EditorView で描く（7.2 節）。ソースの編集がないので、行を押しても移らない。
type Args = { editor: FakeEditorState };

function Panel({ editor }: Args) {
  const ref = useRef<SourceEditorHandle>(null);
  return (
    <EditorContext value={fakeEditor(editor)}>
      <div className="w-90">
        <LabelPanel editorRef={ref} />
      </div>
    </EditorContext>
  );
}

const meta = {
  title: "Editor/LabelPanel",
  parameters: { layout: "padded" },
  args: { editor: {} },
  render: (args) => <Panel {...args} />,
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインのアセンブル済み
export const Assembled: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD } },
};

// デザインのエラーあり: 表の代わりに案内の文
export const WithErrors: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD_WITH_ERRORS } },
};

// 書き換えた後、アセンブルし直す前: 前の結果の表のまま
export const Stale: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD, buildStale: true } },
};
