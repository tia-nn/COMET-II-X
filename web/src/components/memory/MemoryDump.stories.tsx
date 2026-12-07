import type { Meta, StoryObj } from "@storybook/react-vite";
import { type DumpRow, MemoryDump } from "#/components/memory/MemoryDump";

// 画面のデザインの段階 3 の「メモリ」の表。8 ワード × 8 行と文字の列（docs/design/basic/frontend.md 2.3 節）。
// 強調は使う側が決めるので、ここでは決めた値を渡す。

type Options = { pr?: readonly number[]; sp?: number; focused?: "PR" | "SP"; written?: number };

/** 先頭番地と、番地から値の対応から 8 行を作る。 */
function rowsOf(start: number, memory: ReadonlyMap<number, number>, { pr = [], sp, focused, written }: Options = {}): DumpRow[] {
  return Array.from({ length: 8 }, (_, r) => {
    const base = (start + r * 8) & 0xffff;
    const words = Array.from({ length: 8 }, (_, c) => {
      const address = (base + c) & 0xffff;
      const isPR = pr.includes(address);
      const isSP = address === sp;
      const names = [address === pr[0] && "PR", isSP && "SP"].filter((name) => name !== false);
      return {
        address,
        value: memory.get(address) ?? 0,
        label: names.length > 0 ? names.join(" ") : undefined,
        register: isPR || isSP,
        focused: (focused === "PR" && isPR) || (focused === "SP" && isSP),
        written: address === written,
      };
    });
    return { base, words };
  });
}

/** 番地と値の並びから、作り物のメモリを作る。 */
function memoryOf(...blocks: [number, readonly number[]][]): Map<number, number> {
  const memory = new Map<number, number>();
  for (const [start, words] of blocks) {
    words.forEach((w, i) => {
      memory.set((start + i) & 0xffff, w);
    });
  }
  return memory;
}

// デザインの add.mem
const ADD = [0x1210, 0x0005, 0x1220, 0x0003, 0x2412, 0x1230, 0x0008, 0x4413, 0x6300, 0x001e, 0x1200, 0x0001, 0x6400, 0x0020, 0x1200, 0x0000, 0x1100, 0xff01];

const meta = {
  title: "Memory/MemoryDump",
  component: MemoryDump,
  args: { rows: rowsOf(0, new Map()) },
} satisfies Meta<typeof MemoryDump>;

export default meta;

type Story = StoryObj<typeof meta>;

// すべて 0
export const Empty: Story = {};

// デザインと同じ: PR = 0018 の JZE OK（2 ワード）を「PR へ」で追っている。SP（E000）は見えていない
export const Design: Story = {
  args: { rows: rowsOf(0, memoryOf([0x0010, ADD]), { pr: [0x0018, 0x0019], sp: 0xe000, focused: "PR" }) },
};

// どちらも追っていない: PR の命令は青の枠だけ
export const NotFocused: Story = {
  args: { rows: rowsOf(0, memoryOf([0x0010, ADD]), { pr: [0x0018, 0x0019], sp: 0xe000 }) },
};

// PR と SP が同じ画面に見える（SP = 0030）。「SP へ」で追っていれば SP の地が青、PR は枠だけ
export const PRAndSP: Story = {
  args: { rows: rowsOf(0, memoryOf([0x0010, ADD], [0x0030, [0x0012]]), { pr: [0x0018, 0x0019], sp: 0x0030, focused: "SP" }) },
};

// PUSH の直後: SP の番地が直前の書き込み。追っていなければ、枠は青、地はオレンジ
export const PushedNotFocused: Story = {
  args: { rows: rowsOf(0xdfc0, memoryOf([0xdfff, [0x0001]]), { sp: 0xdfff, written: 0xdfff }) },
};

// 直前の書き込み（0013）と PR の命令（0012）が並ぶ
export const Written: Story = {
  args: { rows: rowsOf(0x0010, memoryOf([0x0010, [0x1110, 0x0013, 0x0041, 0x0041]]), { pr: [0x0012], focused: "PR", written: 0x0013 }) },
};

// メモリの終わり: FFC0〜FFF8 の 8 行。上の 8,184 行は隠れている（高さだけの空の行）
export const Last: Story = {
  args: { rows: rowsOf(0xffc0, memoryOf([0xfff8, [0x1111, 0x2222, 0x3333, 0x4444]])), before: 8184 },
  render: (args) => (
    <div className="h-72 overflow-auto" ref={(el) => el?.scrollTo(0, el.scrollHeight)}>
      <MemoryDump {...args} />
    </div>
  ),
};

// 一部の行だけを描く: 上に 2 行、下に 3 行の空きを置き、スクロールする箱に入れる
export const WithSpacers: Story = {
  args: { rows: rowsOf(0x0010, memoryOf([0x0010, ADD]), { pr: [0x0018, 0x0019], focused: "PR" }), before: 2, after: 3 },
  render: (args) => (
    <div className="h-72 overflow-auto">
      <MemoryDump {...args} />
    </div>
  ),
};

// 文字の列: 下位 8 ビットを JIS X 0201 として出す。0x5C は「¥」、0x7E は「‾」、0xA1〜0xDF は半角カナ、
// 制御文字と 0x7F〜0xA0、0xE0〜0xFF は「.」。上位 8 ビットは無視する（FF41 は「A」）
export const Characters: Story = {
  args: {
    rows: rowsOf(
      0,
      memoryOf(
        [0x0000, [0x0041, 0x0042, 0x0043, 0x0020, 0x0061, 0x007a, 0x0030, 0x0039]],
        [0x0008, [0x005c, 0x007e, 0x007d, 0x0021, 0x0040, 0x005b, 0x005d, 0x007f]],
        [0x0010, [0x00a1, 0x00a6, 0x00b1, 0x00b2, 0x00dd, 0x00de, 0x00df, 0x00e0]],
        [0x0018, [0x0000, 0x0009, 0x000a, 0x001f, 0x0080, 0x00a0, 0x00ff, 0xff41]],
      ),
    ),
  },
};

// PR と SP が同じ番地を指す（SP = PR = 0018）
export const PRSameAsSP: Story = {
  args: { rows: rowsOf(0, memoryOf([0x0010, ADD]), { pr: [0x0018, 0x0019], sp: 0x0018, focused: "PR" }) },
};
