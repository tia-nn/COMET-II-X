import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegisterRow } from "#/components/register/RegisterRow";

// レジスタのパネルの 1 行（コンポーネント集の「レジスタ」の行の状態）。
// focused はメインカラーの行、changed は変わった値のアクセントカラー（docs/design/basic/frontend.md 2.2 節）。
const meta = {
  title: "Register/RegisterRow",
  component: RegisterRow,
  args: { name: "GR1", value: 0x0008, showDecimal: true },
  decorators: [
    (Story) => (
      <div className="max-w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RegisterRow>;

export default meta;

type Story = StoryObj<typeof meta>;

// GR: 16 進と符号付き 10 進
export const Default: Story = {};

// PR: 10 進を添えない
export const PR: Story = {
  args: { name: "PR", value: 0x0018, showDecimal: false },
};

// 「PR へ」を押している
export const Focused: Story = {
  args: { name: "PR", value: 0x0018, showDecimal: false, focused: true },
};

// 直前に変わった
export const Changed: Story = {
  args: { changed: true },
};

// 「SP へ」を押していて、値も変わった。値はアクセントカラーを優先する
export const FocusedAndChanged: Story = {
  args: { name: "SP", value: 0xdfff, showDecimal: false, focused: true, changed: true },
};

// 符号付き 10 進の境界: 0x8000 は -32768
export const Negative: Story = {
  args: { value: 0x8000 },
};
