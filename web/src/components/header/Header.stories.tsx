import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Header } from "#/components/header/Header";
import { EditorContext } from "#/hooks/useEditor";
import { SimContext } from "#/hooks/useSim";
import type { AppMode } from "#/model";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { type FakeState, fakeSim } from "#/stories/fakeSim";
import { KERNEL_EDITOR } from "#/stories/kernelProject";

// 画面のデザインの段階 3 のヘッダー（実行の画面）と段階 4a のヘッダー（エディタの画面）。
// 実行の画面の状態は「状態表示のバリエーション」の段階 3 までの状態。ファイルの欄はイメージのパネルにある（basic/frontend.md 2.5 節）。
// 作り物の SimView と EditorView で描く（docs/design/detail/frontend.md 5.2 節）。押せるボタンは状態から決まる（detail/frontend.md 3.3 節）。
// 画面の切り替えのタブを押すと、story の中でモードが変わる。
type Args = { state: FakeState; mode: AppMode; editor: FakeEditorState };

function HeaderWithMode({ state, mode: initialMode, editor }: Args) {
  const [mode, setMode] = useState(initialMode);
  return (
    <SimContext value={fakeSim(state)}>
      <EditorContext value={fakeEditor(editor)}>
        <Header mode={mode} onModeChange={setMode} />
      </EditorContext>
    </SimContext>
  );
}

const meta = {
  title: "Header/Header",
  parameters: { layout: "fullscreen" },
  args: {
    state: { fileName: "add.mem", instructionCount: 5, speed: 10 },
    mode: "run",
    editor: KERNEL_EDITOR,
  },
  argTypes: { mode: { control: "inline-radio", options: ["run", "editor"] } },
  // mode の値を変えたら描き直す
  render: (args) => <HeaderWithMode key={args.mode} {...args} />,
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: add.mem を開いて 5 命令進めた一時停止中
export const Paused: Story = {};

// まだ何も開いていない（ファイルの欄はイメージのパネルにあるので、ヘッダーの見た目は変わらない）
export const NoFile: Story = {
  args: { state: {} },
};

export const Running: Story = {
  args: { state: { fileName: "add.mem", controlState: "running", instructionCount: 12480, speed: 10 } },
};

export const Breakpoint: Story = {
  args: { state: { fileName: "add.mem", controlState: "breakpoint", instructionCount: 9, speed: 10 } },
};

export const PowerOffSuccess: Story = {
  args: { state: { fileName: "add.mem", haltReason: 1, exitCode: 0, instructionCount: 8, speed: 10 } },
};

export const PowerOffFailure: Story = {
  args: { state: { fileName: "add.mem", haltReason: 1, exitCode: 3, instructionCount: 41, speed: 10 } },
};

// 開いた直後: プロジェクトの名前は untitled
export const EditorUntitled: Story = {
  args: { mode: "editor", editor: {} },
};

// エディタの画面: デザインの段階 4b のプロジェクト kernel
export const EditorSaved: Story = {
  args: { mode: "editor" },
};

// エディタの画面で、プロジェクトに保存していない変更がある。未保存の印は出さない（basic/frontend.md 3.2 節）ので、見た目は EditorSaved と同じ
export const EditorDirty: Story = {
  args: { mode: "editor", editor: { ...KERNEL_EDITOR, dirty: true } },
};

// 長いプロジェクトの名前は … で省略する
export const EditorLongName: Story = {
  args: {
    mode: "editor",
    editor: { ...KERNEL_EDITOR, projectName: "interrupt-timer-and-display" },
  },
};

// 段階 3: HLT で割り込みを待っている（実行中でも割り込み待ちと出す。basic/frontend.md 2.1 節）
export const Waiting: Story = {
  args: { state: { fileName: "tick.hex", controlState: "running", waiting: true, instructionCount: 58, speed: 5 } },
};

// 段階 3: IF が 0 のまま HLT して止まった。ステップと実行は押せない
export const Deadlock: Story = {
  args: { state: { fileName: "tick.hex", haltReason: 2, waiting: true, instructionCount: 4, speed: 10 } },
};
