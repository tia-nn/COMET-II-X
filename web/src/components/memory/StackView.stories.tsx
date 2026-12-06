import type { Meta, StoryObj } from "@storybook/react-vite";
import { StackView, type StackWord } from "#/components/memory/StackView";

// 画面のデザインの「値の一覧（スタック、装置レジスタ）」のスタック。SP から 8 ワード（docs/design/basic/frontend.md 2.4 節）。
// 強調は使う側が決めるので、ここでは決めた値を渡す。

/** SP と 8 つの値から、ワードを作る。written の番地は直前の書き込み。 */
function wordsOf(sp: number, values: readonly number[], written: readonly number[] = []): StackWord[] {
  return values.map((value, offset) => {
    const address = (sp + offset) & 0xffff;
    return { offset, address, value, written: written.includes(address) };
  });
}

const meta = {
  title: "Memory/StackView",
  component: StackView,
  args: { words: wordsOf(0xe000, [0, 0, 0, 0, 0, 0, 0, 0]) },
  render: (args) => (
    <div className="max-w-80">
      <StackView {...args} />
    </div>
  ),
} satisfies Meta<typeof StackView>;

export default meta;

type Story = StoryObj<typeof meta>;

// 前にあった段階 1 のデザインと同じ: リセット時の SP = E000。空かどうかは出さない
export const Default: Story = {};

// PUSH を 3 回した後。最後に積んだ SP+0 が直前の書き込み
export const Pushed: Story = {
  args: { words: wordsOf(0xdffd, [0x0003, 0x0002, 0x0001, 0, 0, 0, 0, 0], [0xdffd]) },
};

// 前にあった段階 2 のデザインと同じ: SVC のトラップで 4 ワードを積んだ直後。各ワードの意味は出さない
export const TrapFrame: Story = {
  args: { words: wordsOf(0xcffc, [0x0001, 0x0104, 0x0010, 0xe000, 0, 0, 0, 0], [0xcffc, 0xcffd, 0xcffe, 0xcfff]) },
};

// 番地の回り込み: SP = FFFC なら SP+4 は 0000
export const Wraparound: Story = {
  args: { words: wordsOf(0xfffc, [0x00aa, 0x00bb, 0x00cc, 0x00dd, 0x1210, 0x0001, 0x5555, 0]) },
};

// 符号付き 10 進: 負の数と境界の値（7FFF、8000、FFFF）
export const SignedValues: Story = {
  args: { words: wordsOf(0xdff8, [0x7fff, 0x8000, 0xffff, 0x0001, 0xfffe, 0x1234, 0xabcd, 0]) },
};
