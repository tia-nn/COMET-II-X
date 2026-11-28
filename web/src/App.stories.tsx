import type { Meta, StoryObj } from "@storybook/react-vite";
import { Screen } from "./App";
import { SimContext } from "./hooks/useSim";
import { type FakeState, fakeSim } from "./stories/fakeSim";

// 画面全体。App は SimController（コア）を作るので、story ではその中身の Screen を、
// 作り物の SimView と SimActions で描く（docs/design/frontend.md 4.1 節）。
type Args = { state: FakeState };

const meta = {
  title: "App",
  parameters: { layout: "fullscreen" },
  args: { state: {} },
  render: ({ state }) => (
    <SimContext value={fakeSim(state)}>
      <Screen />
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
