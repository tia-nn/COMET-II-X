import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileTreePanel } from "#/components/editor/FileTreePanel";
import { EditorContext } from "#/hooks/useEditor";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";

// 画面のデザインの段階 4b の「ファイル」。docs/design/basic/frontend.md 3.10 節。
// 作り物の EditorView で描く（detail/frontend.md 5.2 節）。操作は記録するだけなので、ファイルを選んでも作っても木は変わらない。
// フォルダの開閉と名前の変更の始め（新しいファイル、新しいフォルダ、鉛筆、F2）はパネルの中の状態なので、動く。
type Args = { editor: FakeEditorState };

const meta = {
  title: "Editor/FileTreePanel",
  parameters: { layout: "padded" },
  args: { editor: {} },
  render: ({ editor }) => (
    <EditorContext value={fakeEditor(editor)}>
      <div className="w-75">
        <FileTreePanel />
      </div>
    </EditorContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

/** デザインの段階 4b のプロジェクト。中身はツリーに出ないので空にしておく。 */
const DESIGN_FILES = {
  "kernel/boot.cas": "",
  "kernel/trap.cas": "",
  "lib/putc.cas": "",
  "lib/wait.cas": "",
  "user/tick.cas": "",
};
const DESIGN_LINK = ["kernel/boot.cas", "kernel/trap.cas", "lib/putc.cas", "lib/wait.cas", "user/tick.cas"];

// 開いた直後: untitled.cas が 1 つ
export const Untitled: Story = {};

// デザインの段階 4b: kernel/boot.cas を選んでいる
export const Design: Story = {
  args: {
    editor: { files: DESIGN_FILES, link: DESIGN_LINK, selected: "kernel/boot.cas", build: { image: "", programs: [], labels: [], lines: [], errors: [] } },
  },
};

// デザインのエラーあり: kernel/trap.cas にアセンブルのエラー 1 件（選んでいる）
export const WithErrors: Story = {
  args: {
    editor: {
      files: DESIGN_FILES,
      link: DESIGN_LINK,
      selected: "kernel/trap.cas",
      build: {
        image: null,
        programs: [],
        labels: [],
        lines: [],
        errors: [{ file: "kernel/trap.cas", line: 10, column: 15, message: "16 進定数は # の後に 4 桁ちょうど", stage: "assemble" }],
      },
    },
  },
};

// リンクしないファイル（lib/old.cas）と、空のフォルダ（docs）、深いフォルダ。リンクしないファイルのエラーも数に出す
export const UnlinkedAndFolders: Story = {
  args: {
    editor: {
      files: { ...DESIGN_FILES, "lib/old.cas": "", "kernel/drivers/disk/ata.cas": "" },
      folders: ["docs"],
      link: DESIGN_LINK,
      selected: "user/tick.cas",
      build: { image: "", programs: [], labels: [], lines: [], errors: [] },
      unlinkedErrors: [
        { file: "lib/old.cas", line: 2, column: 9, message: "命令コード ld が分からない", stage: "assemble" },
        { file: "kernel/drivers/disk/ata.cas", line: 0, column: 0, message: "START がない", stage: "assemble" },
      ],
    },
  },
};

// ファイルもフォルダもないプロジェクト: 行なし
export const Empty: Story = {
  args: { editor: { files: {}, link: [] } },
};
