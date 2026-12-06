import type { Meta, StoryObj } from "@storybook/react-vite";
import { TraceTable } from "#/components/trace/TraceTable";

// トレースの表（画面のデザインの段階 3 の「トレース」）。行は使う側が決めて渡す。最新の行は地が orange-50。
// 割り込み（ベクタ 8〜15）への進入の行は「割り込み 8（タイマー）」と書く（basic/frontend.md 2.6 節）。
const meta = {
  title: "Trace/TraceTable",
  component: TraceTable,
  args: {
    rows: [
      {
        kind: "inst",
        key: "inst-1",
        n: 1,
        mode: "privileged",
        pr: 0x10,
        iw: [0x1210, 0x0005],
        asm: "LAD GR1,#0005",
        updates: ["GR1 ← 0005"],
        fr: 0,
        mw: undefined,
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-2",
        n: 2,
        mode: "privileged",
        pr: 0x12,
        iw: [0x1220, 0x0003],
        asm: "LAD GR2,#0003",
        updates: ["GR2 ← 0003"],
        fr: 0,
        mw: undefined,
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-3",
        n: 3,
        mode: "privileged",
        pr: 0x14,
        iw: [0x2412],
        asm: "ADDA GR1,GR2",
        updates: ["GR1 ← 0008"],
        fr: 0,
        mw: undefined,
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-4",
        n: 4,
        mode: "privileged",
        pr: 0x15,
        iw: [0x1230, 0x0008],
        asm: "LAD GR3,#0008",
        updates: ["GR3 ← 0008"],
        fr: 0,
        mw: undefined,
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-5",
        n: 5,
        mode: "privileged",
        pr: 0x17,
        iw: [0x4413],
        asm: "CPA GR1,GR3",
        updates: ["FR ← 01"],
        fr: 1,
        mw: undefined,
        latest: true,
      },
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
      {
        kind: "inst",
        key: "inst-1",
        n: 1,
        mode: "privileged",
        pr: 0x10,
        iw: [0x1110, 0x0300],
        asm: "ST GR1,#0300",
        updates: [],
        fr: 0,
        mw: { address: 0x300, value: 0x41 },
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-2",
        n: 2,
        mode: "privileged",
        pr: 0x12,
        iw: [0x7000, 0x0001],
        asm: "PUSH #0001",
        updates: ["SP ← DFFF"],
        fr: 0,
        mw: { address: 0xdfff, value: 1 },
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-3",
        n: 3,
        mode: "privileged",
        pr: 0x14,
        iw: [0x2412],
        asm: "ADDA GR1,GR2",
        updates: ["GR1 ← 8000", "FR ← 06"],
        fr: 6,
        mw: undefined,
        latest: true,
      },
    ],
  },
};

// 比べる前の行がもうない（リングバッファのいちばん古い行）。「更新」欄とモードの列は空
export const NoPrevious: Story = {
  args: {
    rows: [
      {
        kind: "inst",
        key: "inst-9001",
        n: 9001,
        mode: undefined,
        pr: 0x20,
        iw: [0x1210, 0x0001],
        asm: "LAD GR1,#0001",
        updates: undefined,
        fr: 0,
        mw: undefined,
        latest: true,
      },
    ],
  },
};

// 不正命令は逆アセンブルで DC になる（段階 1 では実行されずに止まるので、ふつうは表に出ない）
export const DataWord: Story = {
  args: {
    rows: [
      {
        kind: "inst",
        key: "inst-1",
        n: 1,
        mode: "privileged",
        pr: 0x10,
        iw: [0xf000, 0x0001],
        asm: "DC #F000",
        updates: [],
        fr: 0,
        mw: undefined,
        latest: true,
      },
    ],
  },
};

// 段階 2: カーネルが IRET でユーザーモードへ移り、ユーザーが SVC を呼んでトラップ 4 へ進入した（前にあった段階 2 のデザインのトレース）。
// IRET の行は、実行したときのモード（特権）。トラップの行は、進入した後のモード（特権）で、#、PR、IW は空
export const Trap: Story = {
  args: {
    rows: [
      {
        kind: "inst",
        key: "inst-7",
        n: 7,
        mode: "privileged",
        pr: 0x1b,
        iw: [0x7000, 0x0000],
        asm: "PUSH #0000",
        updates: ["SP ← DFFC"],
        fr: 0,
        mw: { address: 0xdffc, value: 0 },
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-8",
        n: 8,
        mode: "privileged",
        pr: 0x1d,
        iw: [0xa000],
        asm: "IRET",
        updates: ["SP ← E000", "FR ← 10"],
        fr: 0x10,
        mw: undefined,
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-9",
        n: 9,
        mode: "user",
        pr: 0x100,
        iw: [0x1210, 0x0041],
        asm: "LAD GR1,#0041",
        updates: ["GR1 ← 0041"],
        fr: 0x10,
        mw: undefined,
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-10",
        n: 10,
        mode: "user",
        pr: 0x102,
        iw: [0xf000, 0x0001],
        asm: "SVC #0001",
        updates: [],
        fr: 0x10,
        mw: undefined,
        latest: false,
      },
      {
        kind: "trap",
        key: "trap-10-0",
        mode: "privileged",
        vector: 4,
        cause: "SVC",
        updates: ["SP ← CFFC", "FR ← 00"],
        fr: 0,
        mw: [
          { address: 0xcfff, value: 0xe000 },
          { address: 0xcffe, value: 0x0010 },
          { address: 0xcffd, value: 0x0104 },
          { address: 0xcffc, value: 0x0001 },
        ],
        latest: true,
      },
    ],
  },
};

// トラップフレームが番地 0 をまたいで回り込んだ（SP = 0002 で積んだ）。MW 欄は「FFFE〜0001」。トラップの行は最新ではない
export const TrapFrameWraps: Story = {
  args: {
    rows: [
      {
        kind: "trap",
        key: "trap-start-0",
        mode: "privileged",
        vector: 1,
        cause: "特権違反",
        updates: undefined,
        fr: 0,
        mw: [
          { address: 0x0001, value: 0x0002 },
          { address: 0x0000, value: 0x0000 },
          { address: 0xffff, value: 0x0020 },
          { address: 0xfffe, value: 0x9010 },
        ],
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-5",
        n: 5,
        mode: "privileged",
        pr: 0x30,
        iw: [0x1200, 0x0080],
        asm: "LD GR0,#0080",
        updates: undefined,
        fr: 0,
        mw: undefined,
        latest: true,
      },
    ],
  },
};

// デザインの段階 3 と同じ: EI、HLT の後、待っている間にタイマーが 0 になり、割り込み 8 へ進入した。
// 待っている間の行はない（basic/frontend.md 2.6 節）
export const Interrupt: Story = {
  args: {
    rows: [
      {
        kind: "inst",
        key: "inst-57",
        n: 57,
        mode: "privileged",
        pr: 0x24,
        iw: [0xa100],
        asm: "EI",
        updates: ["FR ← 08"],
        fr: 0x08,
        mw: undefined,
        latest: false,
      },
      {
        kind: "inst",
        key: "inst-58",
        n: 58,
        mode: "privileged",
        pr: 0x25,
        iw: [0xa300],
        asm: "HLT",
        updates: [],
        fr: 0x08,
        mw: undefined,
        latest: false,
      },
      {
        kind: "trap",
        key: "trap-58-0",
        mode: "privileged",
        vector: 8,
        cause: "タイマー",
        updates: ["SP ← DFFC", "FR ← 00"],
        fr: 0x00,
        mw: [
          { address: 0xdfff, value: 0xe000 },
          { address: 0xdffe, value: 0x0008 },
          { address: 0xdffd, value: 0x0026 },
          { address: 0xdffc, value: 0x0000 },
        ],
        latest: true,
      },
    ],
  },
};
