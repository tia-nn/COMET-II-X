import type { Meta, StoryObj } from "@storybook/react-vite";
import { ImagePanel } from "#/components/image/ImagePanel";
import { EditorContext } from "#/hooks/useEditor";
import { SimContext } from "#/hooks/useSim";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { type FakeState, fakeSim } from "#/stories/fakeSim";
import { KERNEL_EDITOR, KERNEL_EDITOR_LINK_ERROR } from "#/stories/kernelProject";
import { TICK_BUILD, TICK_FILE_NAME } from "#/stories/tickProgram";

// 画面のデザインの段階 3 の「イメージ（$readmemh）」。見出しの下にファイルの欄がある（docs/design/basic/frontend.md 2.5 節）。
// 作り物の SimView で描く（detail/frontend.md 5.2 節）。
// 行の番地はコアの WebTools.imageLineAddresses で決まる。PR の命令の長さは、作り物のメモリの PR のワードで決まる。
// 「エディタから読み込む」を押せるかは、作り物の EditorView のアセンブルの結果で決まる（5.4 節）。
type Args = { state: FakeState; editor?: FakeEditorState };

/** 番地と値の並びから、作り物のメモリを作る。 */
function memoryOf(start: number, words: readonly number[]): Map<number, number> {
  return new Map(words.map((w, i) => [(start + i) & 0xffff, w]));
}

// デザインの add.mem
const ADD_TEXT = `// add.mem: 5 + 3 = 8 を確かめる
@0010
1210 // 0010:        LAD   GR1,5
0005
1220 // 0012:        LAD   GR2,3
0003
2412 // 0014:        ADDA  GR1,GR2
1230 // 0015:        LAD   GR3,8
0008
4413 // 0017:        CPA   GR1,GR3
6300 // 0018:        JZE   OK
001E
1200 // 001A:        LAD   GR0,1      ; 失敗: 1
0001
6400 // 001C:        JUMP  FIN
0020
1200 // 001E: OK     LAD   GR0,0
0000
1100 // 0020: FIN    ST    GR0,#FF01
FF01
`;
const ADD = [0x1210, 0x0005, 0x1220, 0x0003, 0x2412, 0x1230, 0x0008, 0x4413, 0x6300, 0x001e, 0x1200, 0x0001, 0x6400, 0x0020, 0x1200, 0x0000, 0x1100, 0xff01];

// 長いイメージ: 0010 から 100 個の LAD と、最後に電源オフ
const LONG_TEXT = [
  "// long.hex: 長いイメージ",
  "@0010",
  ...Array.from(
    { length: 100 },
    (_, i) => `1210 // ${(0x10 + i * 2).toString(16).toUpperCase().padStart(4, "0")}: LAD GR1,${i}\n${i.toString(16).toUpperCase().padStart(4, "0")}`,
  ),
  "1100\nFF01",
  "",
].join("\n");
const LONG = Array.from({ length: 100 }, (_, i) => [0x1210, i]).flat();

const meta = {
  title: "Image/ImagePanel",
  args: { state: {} },
  render: ({ state, editor }) => (
    <SimContext value={fakeSim(state)}>
      <EditorContext value={fakeEditor(editor)}>
        <div className="max-w-140">
          <ImagePanel />
        </div>
      </EditorContext>
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// まだ何も開いていない
export const Empty: Story = {};

// デザインと同じ: PR = 0018 の JZE OK（2 ワード）を強調し、0020 にブレークポイントがある
export const Default: Story = {
  args: { state: { fileName: "add.mem", imageText: ADD_TEXT, PR: 0x0018, memory: memoryOf(0x0010, ADD), breakpoints: [0x0020] } },
};

// ブレークポイントで止まった: PR の行にブレークポイントがある
export const AtBreakpoint: Story = {
  args: {
    state: { fileName: "add.mem", imageText: ADD_TEXT, PR: 0x0020, controlState: "breakpoint", memory: memoryOf(0x0010, ADD), breakpoints: [0x0020] },
  },
};

// PR に 1 ワードの命令（ADDA GR1,GR2）。強調は 1 行だけ
export const OneWordInstruction: Story = {
  args: { state: { fileName: "add.mem", imageText: ADD_TEXT, PR: 0x0014, memory: memoryOf(0x0010, ADD) } },
};

// PR がイメージの外（0000）にある。どの行も強調しない
export const PROutsideImage: Story = {
  args: { state: { fileName: "add.mem", imageText: ADD_TEXT, PR: 0x0000, memory: memoryOf(0x0010, ADD) } },
};

// `@` で戻って同じ番地を 2 回書く。番地 0010 の 2 つの行の両方に、ブレークポイントの印と PR の強調が出る。
// 1 回目の行（1210、0005）は 2 回目の行に上書きされたので薄くする。メモリと比べるのは 2 回目の行だけ
export const SameAddressTwice: Story = {
  args: {
    state: {
      fileName: "twice.hex",
      imageText: "@0010\n1210 // 1 回目\n0005\n@0010\n1220 // 2 回目（こちらがメモリに残る）\n0003\n",
      PR: 0x0010,
      memory: memoryOf(0x0010, [0x1220, 0x0003]),
      breakpoints: [0x0010],
    },
  },
};

// 長いイメージ（204 行）: PR の行（00C0、179 行目）が上から 1/3 あたりに来るまでスクロールしている
export const Long: Story = {
  args: { state: { fileName: "long.hex", imageText: LONG_TEXT, PR: 0x00c0, memory: memoryOf(0x0010, LONG), breakpoints: [0x0040] } },
};

// プログラムが自分を書き換えた: 0011（LAD の値）を 0005 → 0007、0018（JZE の第 1 ワード）を 6300 → 6400 に書いた。
// 書き換わった行に今の値を添える。PR の命令の強調は、今のメモリの値（6400 = JUMP、2 ワード）から決まる
export const SelfModified: Story = {
  args: {
    state: {
      fileName: "add.mem",
      imageText: ADD_TEXT,
      PR: 0x0018,
      memory: memoryOf(
        0x0010,
        ADD.map((w, i) => (i === 1 ? 0x0007 : i === 8 ? 0x6400 : w)),
      ),
    },
  },
};

// 開けなかったファイル: ファイルの欄に開けなかった名前を誤りの見た目で出す。中身は前のファイルのまま（basic/frontend.md 2.5 節、detail/frontend.md 3.3 節）
export const FileInvalid: Story = {
  args: {
    state: {
      fileName: "add.mem",
      loadError: { fileName: "bad.mem", line: 3, message: "16 進の数でない" },
      imageText: ADD_TEXT,
      PR: 0x0018,
      memory: memoryOf(0x0010, ADD),
    },
  },
};

// 長いファイルの名前: パネルの幅に収まらない分は … で省略する
export const LongFileName: Story = {
  args: { state: { fileName: "interrupt-timer-and-display-test.mem", imageText: ADD_TEXT, PR: 0x0018, memory: memoryOf(0x0010, ADD) } },
};

// エディタのプロジェクトをリンクできた: 「エディタから読み込む」を押せる（押すとプロジェクトの名前に .hex を付けた tick.hex として開く）
export const EditorAssembled: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD } },
};

// デザインの段階 4b のプロジェクト kernel をリンクできた: 押すと kernel.hex として開く
export const EditorLinkedProject: Story = {
  args: { editor: KERNEL_EDITOR },
};

// エディタのプロジェクトにリンクのエラーがある: 押せない（ホバーで「ソースにエラーがあります」）
export const EditorLinkError: Story = {
  args: { editor: KERNEL_EDITOR_LINK_ERROR },
};

// リンクしないファイルにだけエラーがある: リンクの結果にエラーがないので押せる（basic/frontend.md 3.4 節）
export const EditorUnlinkedError: Story = {
  args: {
    editor: {
      ...KERNEL_EDITOR,
      files: { ...KERNEL_EDITOR.files, "lib/old.cas": "" },
      unlinkedErrors: [{ file: "lib/old.cas", line: 2, column: 9, message: "命令コードは英大文字で書く（ld）", stage: "assemble" }],
    },
  },
};

// エディタのソースを書き換えた後、まだアセンブルし直していない: 押せない（ホバーで「ソースにエラーがあります」）
export const EditorStale: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, build: TICK_BUILD, buildStale: true } },
};
