import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Header } from "#/components/header/Header";
import type { AppMode } from "#/components/header/ScreenTabs";
import { EditorContext } from "#/hooks/useEditor";
import { SimContext } from "#/hooks/useSim";
import { type FakeEditorState, fakeEditor } from "#/stories/fakeEditor";
import { type FakeState, fakeSim } from "#/stories/fakeSim";

// 画面のデザインの段階 3 のヘッダー（実行の画面）と段階 4a のヘッダー（エディタの画面）。
// 実行の画面の状態は「状態表示のバリエーション」の段階 3 までの状態。ファイルの欄はイメージのパネルにある（frontend.md 4.5 節）。
// 作り物の SimView と EditorView で描く（docs/design/frontend.md 7.2 節）。押せるボタンは状態から決まる（frontend.md 3.3 節）。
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
    state: { fileName: "add.mem", instructionCount: 5, speed: "1000" },
    mode: "run",
    editor: { fileName: "tick.cas" },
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
  args: { state: { fileName: "add.mem", controlState: "running", instructionCount: 12480, speed: "1000" } },
};

export const Breakpoint: Story = {
  args: { state: { fileName: "add.mem", controlState: "breakpoint", instructionCount: 9, speed: "1000" } },
};

export const PowerOffSuccess: Story = {
  args: { state: { fileName: "add.mem", haltReason: 1, exitCode: 0, instructionCount: 8, speed: "1000" } },
};

export const PowerOffFailure: Story = {
  args: { state: { fileName: "add.mem", haltReason: 1, exitCode: 3, instructionCount: 41, speed: "1000" } },
};

// 開いた直後: 名前は untitled.cas
export const EditorUntitled: Story = {
  args: { mode: "editor", editor: {} },
};

// エディタの画面: 保存済みの tick.cas
export const EditorSaved: Story = {
  args: { mode: "editor" },
};

// デザインと同じ: エディタの画面で、tick.cas に保存していない変更がある
export const EditorDirty: Story = {
  args: { mode: "editor", editor: { fileName: "tick.cas", dirty: true } },
};

// 長い名前は … で省略し、未保存の印は残す
export const EditorLongName: Story = {
  args: {
    mode: "editor",
    editor: { fileName: "interrupt-timer-and-display.cas", dirty: true },
  },
};

// 段階 3: HLT で割り込みを待っている（実行中でも割り込み待ちと出す。frontend.md 4.1 節）
export const Waiting: Story = {
  args: { state: { fileName: "tick.hex", controlState: "running", waiting: true, instructionCount: 58, speed: "10" } },
};

// 段階 3: IF が 0 のまま HLT して止まった。ステップと実行は押せない
export const Deadlock: Story = {
  args: { state: { fileName: "tick.hex", haltReason: 2, waiting: true, instructionCount: 4, speed: "1000" } },
};
