import type { Meta, StoryObj } from "@storybook/react-vite";
import { DisplayScreen } from "#/components/display/DisplayScreen";

// ディスプレイの画面（画面のデザインの段階 3 の「ディスプレイ」の中身。basic/frontend.md 2.7 節）。
// 行は 80 文字の 25 行。目盛りを出すと、上に桁の目盛り 2 行、左に行の番号が付く。

/** 先頭の行から順に文字を置き、残りを空白で埋めた 25 行。 */
function screen(...texts: string[]): string[] {
  return Array.from({ length: 25 }, (_, i) => (texts[i] ?? "").padEnd(80, " "));
}

const meta = {
  title: "Display/DisplayScreen",
  component: DisplayScreen,
  args: { lines: screen("HELLO") },
  decorators: [
    (Story) => (
      <div className="overflow-x-auto p-3.5">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DisplayScreen>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインの段階 3 と同じ: tick.hex が 5 文字まで出した
export const Default: Story = {};

// 0 で埋めた画面（空白だけ）
export const Blank: Story = {
  args: { lines: screen() },
};

// コンポーネント集と同じ 2 行。半角カナと ¥ も出る
export const SeveralLines: Story = {
  args: { lines: screen("HELLO", "COMET II/X", "ｺﾒｯﾄ ¥100") },
};

// 80 桁と 25 行の端まで埋めた
export const Full: Story = {
  args: { lines: Array.from({ length: 25 }, (_, r) => String.fromCharCode(0x41 + (r % 26)).repeat(80)) },
};

// 桁と行の目盛りを出す
export const Ruler: Story = {
  args: { lines: screen("HELLO", "COMET II/X"), showRuler: true },
};
