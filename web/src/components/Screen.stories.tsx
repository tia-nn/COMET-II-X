import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Screen } from "#/components/Screen";
import { EditorContext } from "#/hooks/useEditor";
import { SimContext } from "#/hooks/useSim";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { type FakeState, fakeSim } from "#/stories/fakeSim";
import { TICK_BUILD_WITH_ERRORS, TICK_FILE_NAME, TICK_SOURCE_WITH_ERRORS } from "#/stories/tickProgram";

// 画面全体（ヘッダーと、モードで切り替わる中身）。App は SimController（コア）を作るので、story ではその中身の Screen を、
// 作り物の SimView と EditorView で描く（docs/design/detail/frontend.md 2.1 節）。
// 画面のモードは Screen が持つので、エディタの画面はヘッダーのタブを押して出す（5.1 節）。
// 中身のパネルの状態の違いは RunnerScreen と EditorScreen の story で見る。
type Args = { state: FakeState; editor: FakeEditorState };

const meta = {
  title: "Screen",
  parameters: { layout: "fullscreen" },
  args: {
    state: { fileName: "add.mem", instructionCount: 5, speed: 10 },
    editor: { fileName: TICK_FILE_NAME, source: TICK_SOURCE_WITH_ERRORS, build: TICK_BUILD_WITH_ERRORS, dirty: true },
  },
  render: ({ state, editor }) => (
    <SimContext value={fakeSim(state)}>
      <EditorContext value={fakeEditor(editor)}>
        <Screen />
      </EditorContext>
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// 開いたとき: 実行の画面（デザインと同じ、add.mem を開いて 5 命令進めた一時停止中）
export const Run: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("tab", { name: "実行" })).toHaveAttribute("aria-selected", "true");
  },
};

// ヘッダーの「エディタ」のタブを押した後: エディタの画面（デザインの段階 4a のエラーあり）
export const Editor: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "エディタ" }));
    await expect(canvas.getByRole("tab", { name: "エディタ" })).toHaveAttribute("aria-selected", "true");
  },
};

// エディタの画面から「実行」のタブで戻る
export const BackToRun: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "エディタ" }));
    await userEvent.click(canvas.getByRole("tab", { name: "実行" }));
    await expect(canvas.getByRole("tab", { name: "実行" })).toHaveAttribute("aria-selected", "true");
  },
};
