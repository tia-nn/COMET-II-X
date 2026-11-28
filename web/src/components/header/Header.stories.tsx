import type { Meta, StoryObj } from "@storybook/react-vite";
import { SimContext } from "../../hooks/useSim";
import { type FakeState, fakeSim } from "../../stories/fakeSim";
import { Header } from "./Header";

// 画面のデザインの段階 1 のヘッダーと、「状態表示のバリエーション」の段階 1 の状態。
// 作り物の SimView で描く（docs/design/frontend.md 4.8 節）。押せるボタンは状態から決まる（frontend.md 3.3 節）。
type Args = { state: FakeState };

const meta = {
  title: "Header/Header",
  parameters: { layout: "fullscreen" },
  args: { state: { fileName: "add.mem", instructionCount: 5, speed: "1000" } },
  render: ({ state }) => (
    <SimContext value={fakeSim(state)}>
      <Header />
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: add.mem を開いて 5 命令進めた一時停止中
export const Paused: Story = {};

// まだ何も開いていない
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

export const Illegal: Story = {
  args: { state: { fileName: "add.mem", haltReason: 2, instructionCount: 17, speed: "1000" } },
};

// 開けなかったファイル。メモリなどは前のまま（frontend.md 3.3 節）
export const FileInvalid: Story = {
  args: { state: { fileName: "add.mem", loadError: { fileName: "bad.mem", line: 3, message: "16 進の数でない" }, instructionCount: 5, speed: "1000" } },
};
