import type { Meta, StoryObj } from "@storybook/react-vite";
import { TraceRaw } from "./TraceRaw";

// トレースのそのままの行。コアの出した文字列を並べる（停止の行も含む）。
const meta = {
  title: "Trace/TraceRaw",
  component: TraceRaw,
  args: {
    lines: [
      "#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
      "#2 PR=0012 IW=1220,0003 GR=0000,0005,0003,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
      "#3 PR=0014 IW=2412 GR=0000,0008,0003,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
    ],
  },
  render: (args) => (
    <div className="max-w-240 overflow-auto bg-white">
      <TraceRaw {...args} />
    </div>
  ),
} satisfies Meta<typeof TraceRaw>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

// 電源オフで止まった（最後に停止の行）
export const PowerOff: Story = {
  args: {
    lines: [
      "#8 PR=001E IW=1200,0000 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
      "#9 PR=0020 IW=1100,FF01 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=FF01:0000",
      "HALT POWEROFF",
    ],
  },
};
