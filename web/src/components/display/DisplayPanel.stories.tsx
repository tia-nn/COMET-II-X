import type { Meta, StoryObj } from "@storybook/react-vite";
import { DisplayPanel } from "#/components/display/DisplayPanel";
import { SimContext } from "#/hooks/useSim";
import { type FakeState, fakeSim } from "#/stories/fakeSim";

// ディスプレイのパネル（画面のデザインの段階 3 の「ディスプレイ」。basic/frontend.md 2.7 節）。
// 作り物の SimView のメモリから、E000 +（行 × 128）+ 桁 を読んで描く。story の中でも目盛りのチェックを操作できる。
type Args = { state: FakeState };

/** 行と桁に文字列を書いた作り物のメモリ。 */
function displayMemory(...texts: [row: number, column: number, text: string][]): Map<number, number> {
  const memory = new Map<number, number>();
  for (const [row, column, text] of texts) {
    [...text].forEach((ch, i) => {
      memory.set(0xe000 + row * 128 + column + i, ch.charCodeAt(0));
    });
  }
  return memory;
}

const meta = {
  title: "Display/DisplayPanel",
  args: { state: {} },
  render: ({ state }) => (
    <SimContext value={fakeSim(state)}>
      <DisplayPanel />
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// リセット直後（メモリは 0 なので空白）
export const Blank: Story = {};

// デザインの段階 3 と同じ: tick.hex が 5 文字まで出した
export const Hello: Story = {
  args: { state: { memory: displayMemory([0, 0, "HELLO"]) } },
};

// 上位 8 ビットは無視し、図形文字でない符号は空白。桁 80 以降（E050）は出ない
export const IgnoredCodes: Story = {
  args: {
    state: {
      memory: new Map([
        [0xe000, 0x1241],
        [0xe001, 0x000a],
        [0xe002, 0x0042],
        [0xe050, 0x0058],
        [0xe080, 0x00b1],
      ]),
    },
  },
};
