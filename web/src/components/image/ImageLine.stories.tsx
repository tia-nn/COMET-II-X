import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ImageLine } from "#/components/image/ImageLine";

// イメージの 1 行（画面のデザインの段階 3 の「イメージ（$readmemh）」の行）。行の種類と、PR、ブレークポイントの見た目。
const meta = {
  title: "Image/ImageLine",
  component: ImageLine,
  args: {
    no: 3,
    text: "1210 // 0010:        LAD   GR1,5",
    address: 0x0010,
    pr: false,
    prFirst: false,
    breakpoint: false,
    onToggleBreakpoint: fn(),
  },
  render: (args) => (
    <div className="max-w-140 bg-white">
      <ImageLine {...args} />
    </div>
  ),
} satisfies Meta<typeof ImageLine>;

export default meta;

type Story = StoryObj<typeof meta>;

// ワードの行。左の列にマウスを載せると薄い点が出る
export const Word: Story = {};

// PR の 1 ワード目の行（地と左の線）
export const PRFirst: Story = {
  args: { no: 15, text: "6300 // 0018:        JZE   OK", address: 0x0018, pr: true, prFirst: true },
};

// PR の 2 ワード目の行（地だけ）
export const PRSecond: Story = {
  args: { no: 16, text: "001E", address: 0x0019, pr: true },
};

// ブレークポイントを置いた行
export const Breakpoint: Story = {
  args: { no: 21, text: "1100 // 0020: FIN    ST    GR0,#FF01", address: 0x0020, breakpoint: true },
};

// ブレークポイントで止まった（PR の行にブレークポイントがある）
export const BreakpointOnPR: Story = {
  args: { ...PRFirst.args, breakpoint: true },
};

// `@` の行。ブレークポイントは置けない
export const Directive: Story = {
  args: { no: 2, text: "@0010", address: -1 },
};

// コメントだけの行。ブレークポイントは置けない
export const Comment: Story = {
  args: { no: 1, text: "// add.mem: 5 + 3 = 8 を確かめる", address: -1 },
};

// 空の行
export const Blank: Story = {
  args: { no: 4, text: "", address: -1 },
};

// 前に空白のあるワードの行（空白はそのまま出す）
export const Indented: Story = {
  args: { no: 5, text: "    0005    // 字下げした行", address: 0x0011 },
};

// メモリの値が書き換わった: 今の値をオレンジで添える
export const Changed: Story = {
  args: { no: 5, text: "0005 // 0011: 書き換えられるデータ", address: 0x0011, current: 0x0006 },
};

// PR の命令が書き換わった（PR の強調と今の値の両方）
export const ChangedOnPR: Story = {
  args: { ...PRFirst.args, current: 0x6400 },
};

// `@` で戻った後の行に上書きされた行（薄くする）
export const Overwritten: Story = {
  args: { no: 2, text: "1210 // 1 回目", address: 0x0010, overwritten: true },
};
