import type { Meta, StoryObj } from "@storybook/react-vite";
import { EditorScreen } from "#/components/EditorScreen";
import { EditorContext } from "#/hooks/useEditor";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { KERNEL_EDITOR, KERNEL_EDITOR_ASSEMBLE_ERROR, KERNEL_EDITOR_LINK_ERROR } from "#/stories/kernelProject";
import { TICK_BUILD, TICK_FILE_NAME, TICK_SOURCE } from "#/stories/tickProgram";

// エディタの画面の中身（ヘッダーの下。デザインの段階 4b）。docs/design/basic/frontend.md 3 章。
// 左の列にファイルのツリーとリンクの順、真ん中にソースのパネル、右の列にラベルの表とイメージのパネル（3.8 節）。
// パネルの高さは画面の高さに合わせるので、Screen と同じく画面の高さの縦の箱に入れる（ヘッダーはない）。
// 作り物の EditorView で描く。操作は記録するだけで、プロジェクトは変わらない（ツリーの開閉と名前の変更の始めはパネルの中の状態なので動く）。
// デザインの Tweaks の「リンク済み」「アセンブルのエラー」「リンクのエラー」を、それぞれ 1 つの story にする。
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

// 開いた直後: 空の untitled.cas が 1 つ
export const Default: Story = {};

// デザインの段階 4b のリンク済み: kernel/boot.cas を選んでいる。番地の列、先頭の番地、プログラムごとのラベル、イメージが出る
export const Linked: Story = {
  args: { editor: KERNEL_EDITOR },
};

// デザインのアセンブルのエラー: kernel/trap.cas の 10 行。ツリーにエラーの数、ソースに印、問題の一覧に 1 件。番地とラベルとイメージは出さない
export const AssembleError: Story = {
  args: { editor: KERNEL_EDITOR_ASSEMBLE_ERROR },
};

// デザインのリンクのエラー: lib/wait.cas を外したので user/tick.cas の WAIT が解決できない。問題の一覧にリンクの印、リンクの順の下にリンクしないファイル
export const LinkError: Story = {
  args: { editor: KERNEL_EDITOR_LINK_ERROR },
};

// リンクのエラーのまま、リンクしないファイル（lib/wait.cas）を選んでいる: 番地の列は出さず、見出しの印はそのファイルのアセンブルの結果
export const UnlinkedSelected: Story = {
  args: { editor: { ...KERNEL_EDITOR_LINK_ERROR, selected: "lib/wait.cas" } },
};

// ファイル 1 つのプロジェクト（tick.cas）
export const OneFile: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE, build: TICK_BUILD } },
};

// 低い画面: ソースの編集の部分の中でスクロールする
export const Short: Story = {
  args: { editor: KERNEL_EDITOR },
  render: ({ editor }) => (
    <EditorContext value={fakeEditor(editor)}>
      <div className="flex h-100 flex-col">
        <EditorScreen />
      </div>
    </EditorContext>
  ),
};
