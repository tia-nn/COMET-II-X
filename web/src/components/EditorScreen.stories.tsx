import type { Meta, StoryObj } from "@storybook/react-vite";
import { EditorScreen } from "#/components/EditorScreen";
import { EditorContext } from "#/hooks/useEditor";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { TICK_BUILD, TICK_BUILD_WITH_ERRORS, TICK_FILE_NAME, TICK_SOURCE, TICK_SOURCE_WITH_ERRORS } from "#/stories/tickProgram";

// エディタの画面の中身（ヘッダーの下。デザインの段階 4a）。docs/design/basic/frontend.md 3 章。
// パネルの高さは画面の高さに合わせるので、Screen と同じく画面の高さの縦の箱に入れる（ヘッダーはない）。
// 作り物の EditorView で描く。書き換えは記録するだけで、アセンブルし直さない。
type Args = { editor: FakeEditorState };

const meta = {
  title: "EditorScreen",
  parameters: { layout: "fullscreen" },
  args: { editor: {} },
  render: ({ editor }) => (
    <EditorContext value={fakeEditor(editor)}>
      <div className="flex h-screen flex-col">
        <EditorScreen />
      </div>
    </EditorContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// 開いた直後: 空のソース
export const Default: Story = {};

// デザインの段階 4a のエラーあり（保存していない変更あり。印は出さない）
export const WithErrors: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE_WITH_ERRORS, build: TICK_BUILD_WITH_ERRORS, dirty: true } },
};

// デザインの段階 4a のアセンブル済み
export const Assembled: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE, build: TICK_BUILD } },
};

// 低い画面: ソースの編集の部分の中でスクロールする
export const Short: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE, build: TICK_BUILD } },
  render: ({ editor }) => (
    <EditorContext value={fakeEditor(editor)}>
      <div className="flex h-100 flex-col">
        <EditorScreen />
      </div>
    </EditorContext>
  ),
};
