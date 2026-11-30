import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { type AppMode } from "#/App";
import { EditorContext } from "#/hooks/useEditor";
import { SimContext } from "#/hooks/useSim";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { type FakeState, fakeSim } from "#/stories/fakeSim";
import { TICK_BUILD, TICK_BUILD_WITH_ERRORS, TICK_FILE_NAME, TICK_SOURCE, TICK_SOURCE_WITH_ERRORS } from "#/stories/tickProgram";
import { Screen } from "#/components/Screen";

// 画面全体。App は SimController（コア）を作るので、story ではその中身の Screen を、
// 作り物の SimView と SimActions で描く（docs/design/frontend.md 2.1 節）。
type Args = { state: FakeState; mode: AppMode; onModeChange: (mode: AppMode) => void; editor: FakeEditorState };

const meta = {
  title: "Screen",
  parameters: { layout: "fullscreen" },
  args: {
    state: {},
    mode: "run",
    onModeChange: fn(),
    editor: { fileName: "tick.cas" },
  },
  argTypes: { mode: { control: "inline-radio", options: ["run", "editor"] } },
  render: ({ state, mode, onModeChange, editor }) => (
    <SimContext value={fakeSim(state)}>
      <EditorContext value={fakeEditor(editor)}>
        <Screen mode={mode} onModeChange={onModeChange} />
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

// エディタの画面（デザインの段階 4a のエラーあり）。今はソースのパネルだけを幅いっぱいに置く
export const Editor: Story = {
  args: { mode: "editor", editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE_WITH_ERRORS, build: TICK_BUILD_WITH_ERRORS, dirty: true } },
};

// エディタの画面（デザインの段階 4a のアセンブル済み）
export const EditorAssembled: Story = {
  args: { mode: "editor", editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE, build: TICK_BUILD } },
};
