import type { Meta, StoryObj } from "@storybook/react-vite";
import { SimContext } from "../../hooks/useSim";
import { type FakeState, fakeSim } from "../../stories/fakeSim";
import { TracePanel } from "./TracePanel";

// 画面のデザインの段階 1 の「トレース」。作り物の SimView のトレースで描く（docs/design/frontend.md 4.8 節）。
// 「命令」欄はコアの WebTools.disassemble で、「更新」欄は 1 つ前の命令の行と比べて作る。
type Args = { state: FakeState };

const meta = {
  title: "Trace/TracePanel",
  parameters: { layout: "padded" },
  args: { state: {} },
  render: ({ state }) => (
    <SimContext value={fakeSim(state)}>
      <TracePanel />
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// リセットの直後（トレースが空）
export const Empty: Story = {};

// デザインと同じ: add.mem の 5 命令。1 行目は通し番号 1 なので、リセット時の値と比べる
export const Default: Story = {
  args: {
    state: {
      trace: [
        "#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#2 PR=0012 IW=1220,0003 GR=0000,0005,0003,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#3 PR=0014 IW=2412 GR=0000,0008,0003,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#4 PR=0015 IW=1230,0008 GR=0000,0008,0003,0008,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#5 PR=0017 IW=4413 GR=0000,0008,0003,0008,0000,0000,0000,0000 SP=E000 FR=01 MW=-",
      ],
    },
  },
};

// 電源オフで止まった。表には停止の行を出さない（そのままの行には出る）。最新の行は ST GR0,#FF01
export const PowerOff: Story = {
  args: {
    state: {
      haltReason: 1,
      trace: [
        "#8 PR=001E IW=1200,0000 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#9 PR=0020 IW=1100,FF01 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=FF01:0000",
        "HALT POWEROFF",
      ],
    },
  },
};

// 長いトレース（300 行）: 最新の 200 行（#101〜#300）だけを描き、いちばん下までスクロールしている。
// #101 の「更新」欄は、描く範囲の外の #100 と比べる
export const Long: Story = {
  args: {
    state: {
      trace: Array.from({ length: 300 }, (_, i) => {
        const n = i + 1;
        const gr1 = n.toString(16).toUpperCase().padStart(4, "0");
        return `#${n} PR=0012 IW=1211,0001 GR=0000,${gr1},0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-`;
      }),
    },
  },
};
