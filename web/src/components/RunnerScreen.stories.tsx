import type { Meta, StoryObj } from "@storybook/react-vite";
import { RunnerScreen } from "#/components/RunnerScreen";
import { EditorContext } from "#/hooks/useEditor";
import { SimContext } from "#/hooks/useSim";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { type FakeState, fakeSim } from "#/stories/fakeSim";
import { TICK_BUILD, TICK_FILE_NAME, TICK_SOURCE } from "#/stories/tickProgram";

// 実行の画面の中身（ヘッダーの下）。docs/design/frontend.md 4 章。
// レジスタ、メモリのダンプ、イメージのパネルを 1 行に並べ（幅が足りなければ折り返す）、その下にディスプレイとトレースを置く。
// 作り物の SimView と SimActions で描く。イメージのパネルの「エディタから読み込む」が EditorView を読むので、作り物の EditorView も入れる。
type Args = { state: FakeState; editor: FakeEditorState };

const meta = {
  title: "RunnerScreen",
  parameters: { layout: "fullscreen" },
  args: { state: {}, editor: { fileName: TICK_FILE_NAME } },
  render: ({ state, editor }) => (
    <SimContext value={fakeSim(state)}>
      <EditorContext value={fakeEditor(editor)}>
        <RunnerScreen />
      </EditorContext>
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// まだ何も開いていない（リセット直後）
export const Default: Story = {};

// デザインと同じ: add.mem を開いて 5 命令進めた一時停止中
export const Paused: Story = {
  args: { state: { fileName: "add.mem", instructionCount: 5, speed: "1000" } },
};

export const Running: Story = {
  args: { state: { fileName: "add.mem", controlState: "running", instructionCount: 12480 } },
};

export const PowerOff: Story = {
  args: { state: { fileName: "add.mem", haltReason: 1, exitCode: 0, instructionCount: 8 } },
};

// 段階 3: タイマーの割り込みへ進入した直後（デザインの段階 3 に近い状態）。
// FR の IF が 1 → 0、SP が E000 → DFFC、ディスプレイに HELLO、トレースの最新の行は「割り込み 8（タイマー）」
const TICK_GR = "0000,000A,0005,0000,0000,0000,0000,0000";
export const Interrupt: Story = {
  args: {
    state: {
      fileName: "tick.hex",
      PR: 0x0050,
      SP: 0xdffc,
      FR: 0x00,
      GR: [0, 0x000a, 0x0005, 0, 0, 0, 0, 0],
      instructionCount: 58,
      before: { sp: 0xe000, fr: 0x08 },
      speed: "1000",
      memory: new Map<number, number>([
        [0x0008, 0x0050],
        [0x0024, 0xa100],
        [0x0025, 0xa300],
        [0x0050, 0x1012],
        [0x0051, 0x0060],
        [0xdffc, 0x0000],
        [0xdffd, 0x0026],
        [0xdffe, 0x0008],
        [0xdfff, 0xe000],
        ...[..."HELLO"].map((ch, i): [number, number] => [0xe000 + i, ch.charCodeAt(0)]),
      ]),
      trace: [
        `#57 PR=0024 IW=A100 GR=${TICK_GR} SP=E000 FR=08 MW=-`,
        `#58 PR=0025 IW=A300 GR=${TICK_GR} SP=E000 FR=08 MW=-`,
        "TRAP V=08 PR=0050 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0008,DFFD:0026,DFFC:0000",
      ],
    },
  },
};

// エディタのソースがアセンブル済み: イメージのパネルの「エディタから読み込む」を押せる（5.4 節）
export const EditorAssembled: Story = {
  args: { editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE, build: TICK_BUILD } },
};

// 狭い画面: パネルが折り返して縦に並ぶ
export const Narrow: Story = {
  args: { state: { fileName: "add.mem", instructionCount: 5, speed: "1000" } },
  globals: { viewport: { value: "mobile2" } },
};
