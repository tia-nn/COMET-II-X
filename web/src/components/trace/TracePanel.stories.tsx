import type { Meta, StoryObj } from "@storybook/react-vite";
import { TracePanel } from "#/components/trace/TracePanel";
import { SimContext } from "#/hooks/useSim";
import { type FakeState, fakeSim } from "#/stories/fakeSim";

// 画面のデザインの段階 3 の「トレース」。作り物の SimView のトレースで描く（docs/design/detail/frontend.md 5.2 節）。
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

// 電源オフで止まった。表には停止の行を出さない。最新の行は ST GR0,#FF01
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

// 段階 2（前にあった段階 2 のデザインのトレース）: 特権モードでトラップフレームを積み、IRET でユーザーモードへ移り、SVC 1 でトラップ 4 へ進入した。
// - IRET の行のモードは、実行したときの特権。次の LAD からユーザー
// - SVC の命令の行の後にトラップの行。トラップの行のモードは進入した後の特権で、「更新」は SP と FR
// - トラップの後の命令の行は、トラップの行の SP、FR と、その前の命令の行の GR と比べる（GR2 だけが変わる）
export const Trap: Story = {
  args: {
    state: {
      trace: [
        `#7 PR=001B IW=7000,0000 GR=0000,D000,0000,0000,0000,0000,0000,0000 SP=DFFC FR=00 MW=DFFC:0000`,
        `#8 PR=001D IW=A000 GR=0000,D000,0000,0000,0000,0000,0000,0000 SP=E000 FR=10 MW=-`,
        `#9 PR=0100 IW=1210,0041 GR=0000,0041,0000,0000,0000,0000,0000,0000 SP=E000 FR=10 MW=-`,
        `#10 PR=0102 IW=F000,0001 GR=0000,0041,0000,0000,0000,0000,0000,0000 SP=E000 FR=10 MW=-`,
        "TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001",
        `#11 PR=0040 IW=1220,0007 GR=0000,0041,0007,0000,0000,0000,0000,0000 SP=CFFC FR=00 MW=-`,
      ],
    },
  },
};

// 最新の行がトラップの行（フォールト: ユーザーモードで特権命令の LDC を実行し、命令の行は出ずに特権違反のトラップ 1 だけが出た）
export const TrapLatest: Story = {
  args: {
    state: {
      trace: [
        `#9 PR=0100 IW=1210,0041 GR=0000,0041,0000,0000,0000,0000,0000,0000 SP=E000 FR=10 MW=-`,
        "TRAP V=01 PR=0030 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0102,CFFC:9010",
      ],
    },
  },
};

// バッファのいちばん古い行がトラップの行で、その前の命令の行が残っていない（古い行が捨てられた）。
// トラップの行は比べる前の行がないので「更新」欄が空。次の命令の行は GR が分からないので「更新」欄が空で、モードはトラップの行の FR から特権
export const TrapWithoutGR: Story = {
  args: {
    state: {
      trace: [
        "TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001",
        `#11 PR=0040 IW=1220,0007 GR=0000,0041,0007,0000,0000,0000,0000,0000 SP=CFFC FR=00 MW=-`,
      ],
    },
  },
};
