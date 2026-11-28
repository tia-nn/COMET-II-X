import type { Meta, StoryObj } from "@storybook/react-vite";
import { TraceTable } from "./TraceTable";

// トレースの表（画面のデザインの段階 1 の「トレース」）。行は使う側が決めて渡す。最新の行は地が orange-50。
const meta = {
  title: "Trace/TraceTable",
  component: TraceTable,
  args: {
    rows: [
      { n: 1, pr: 0x10, iw: [0x1210, 0x0005], asm: "LAD GR1,#0005", updates: ["GR1 ← 0005"], fr: 0, mw: undefined, latest: false },
      { n: 2, pr: 0x12, iw: [0x1220, 0x0003], asm: "LAD GR2,#0003", updates: ["GR2 ← 0003"], fr: 0, mw: undefined, latest: false },
      { n: 3, pr: 0x14, iw: [0x2412], asm: "ADDA GR1,GR2", updates: ["GR1 ← 0008"], fr: 0, mw: undefined, latest: false },
      { n: 4, pr: 0x15, iw: [0x1230, 0x0008], asm: "LAD GR3,#0008", updates: ["GR3 ← 0008"], fr: 0, mw: undefined, latest: false },
      { n: 5, pr: 0x17, iw: [0x4413], asm: "CPA GR1,GR3", updates: ["FR ← 01"], fr: 1, mw: undefined, latest: true },
    ],
  },
  render: (args) => (
    <div className="max-w-240 overflow-auto bg-white">
      <TraceTable {...args} />
    </div>
  ),
} satisfies Meta<typeof TraceTable>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: add.mem の 5 命令
export const Default: Story = {};

// メモリへの書き込み（MW）と、複数の更新（PUSH で SP、続けて CALL）
export const WritesAndUpdates: Story = {
  args: {
    rows: [
      { n: 1, pr: 0x10, iw: [0x1110, 0x0300], asm: "ST GR1,#0300", updates: [], fr: 0, mw: { address: 0x300, value: 0x41 }, latest: false },
      { n: 2, pr: 0x12, iw: [0x7000, 0x0001], asm: "PUSH #0001", updates: ["SP ← DFFF"], fr: 0, mw: { address: 0xdfff, value: 1 }, latest: false },
      { n: 3, pr: 0x14, iw: [0x2412], asm: "ADDA GR1,GR2", updates: ["GR1 ← 8000", "FR ← 06"], fr: 6, mw: undefined, latest: true },
    ],
  },
};

// 比べる前の行がもうない（リングバッファのいちばん古い行）。「更新」欄は空
export const NoPrevious: Story = {
  args: {
    rows: [{ n: 9001, pr: 0x20, iw: [0x1210, 0x0001], asm: "LAD GR1,#0001", updates: undefined, fr: 0, mw: undefined, latest: true }],
  },
};

// 不正命令は逆アセンブルで DC になる（段階 1 では実行されずに止まるので、ふつうは表に出ない）
export const DataWord: Story = {
  args: {
    rows: [{ n: 1, pr: 0x10, iw: [0xf000, 0x0001], asm: "DC #F000", updates: [], fr: 0, mw: undefined, latest: true }],
  },
};
