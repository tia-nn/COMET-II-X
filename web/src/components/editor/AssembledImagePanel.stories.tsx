import type { Meta, StoryObj } from "@storybook/react-vite";
import { AssembledImagePanel } from "#/components/editor/AssembledImagePanel";
import { EditorContext } from "#/hooks/useEditor";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { TICK_BUILD, TICK_BUILD_WITH_ERRORS, TICK_FILE_NAME } from "#/stories/tickProgram";

// 画面のデザインの段階 4a の「イメージ（$readmemh）」と、コンポーネント集の「イメージとダウンロード」。docs/design/basic/frontend.md 3.7 節。
// 作り物の EditorView で描く（7.2 節）。ダウンロードのボタンは EditorActions.downloadImage を記録するだけ。
type Args = { editor: FakeEditorState };

const meta = {
  title: "Editor/AssembledImagePanel",
  parameters: { layout: "padded" },
  args: { editor: {} },
  render: ({ editor }) => (
    <EditorContext value={fakeEditor(editor)}>
      <div className="w-90">
        <AssembledImagePanel />
      </div>
    </EditorContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインのアセンブル済み: イメージと、押せるダウンロード（tick.hex）
export const Assembled: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD } },
};

// デザインのエラーあり: 案内の文と、押せないダウンロード
export const WithErrors: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD_WITH_ERRORS } },
};

// 書き換えた後、アセンブルし直す前: 前の結果のイメージを出したまま、ダウンロードだけ押せない
export const Stale: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD, buildStale: true } },
};

// 開いた直後（untitled.cas、空のソースでエラー）
export const Untitled: Story = {};

// 長い名前: ボタンの文字は … で省略する
export const LongName: Story = {
  args: { editor: { fileName: "a-very-long-source-file-name-for-the-timer-demo.cas", build: TICK_BUILD } },
};
