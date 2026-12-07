import type { Meta, StoryObj } from "@storybook/react-vite";
import { LinkOrderPanel } from "#/components/editor/LinkOrderPanel";
import { EditorContext } from "#/hooks/useEditor";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { KERNEL_EDITOR, KERNEL_EDITOR_LINK_ERROR } from "#/stories/kernelProject";

// 画面のデザインの段階 4b の「リンクの順」。docs/design/basic/frontend.md 3.11 節。
// 作り物の EditorView で描く（detail/frontend.md 5.2 節）。操作は記録するだけなので、押しても並びは変わらない。
type Args = { editor: FakeEditorState };

const meta = {
  title: "Editor/LinkOrderPanel",
  parameters: { layout: "padded" },
  args: { editor: {} },
  render: ({ editor }) => (
    <EditorContext value={fakeEditor(editor)}>
      <div className="w-75">
        <LinkOrderPanel />
      </div>
    </EditorContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインの段階 4b のリンク済み: 5 つのファイルと先頭の番地。kernel/boot.cas を選んでいる
export const Kernel: Story = {
  args: { editor: KERNEL_EDITOR },
};

// デザインのリンクのエラー: lib/wait.cas を外した。番地は出さず、下に「リンクしないファイル」
export const LinkError: Story = {
  args: { editor: KERNEL_EDITOR_LINK_ERROR },
};

// 開いた直後: untitled.cas が 1 つ（上へも下へも押せない）
export const Untitled: Story = {};

// リンクの順が空: 案内の文と、リンクしないファイルの一覧
export const Empty: Story = {
  args: {
    editor: {
      ...KERNEL_EDITOR,
      link: [],
      selected: "kernel/boot.cas",
      build: {
        image: null,
        programs: [],
        labels: [],
        lines: [],
        errors: [{ file: "", line: 0, column: 0, message: "プログラムが 1 つもない", stage: "link" }],
      },
    },
  },
};
