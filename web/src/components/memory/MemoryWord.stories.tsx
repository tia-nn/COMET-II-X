import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryWord } from "#/components/memory/MemoryWord";

// 画面のデザインの「コンポーネント集」の「メモリのセル」。強調の組み合わせごとの見た目（docs/design/basic/frontend.md 2.3 節）。
// 枠: PR の命令と SP は青、直前の書き込みはオレンジ。地: 追っているレジスタは青、直前の書き込みはオレンジ。
const meta = {
  title: "Memory/MemoryWord",
  component: MemoryWord,
  args: { value: 0x1210 },
  render: (args) => (
    <div className="w-16">
      <MemoryWord {...args} />
    </div>
  ),
} satisfies Meta<typeof MemoryWord>;

export default meta;

type Story = StoryObj<typeof meta>;

// ふだん
export const Normal: Story = {};

// 0 は薄く出す
export const Zero: Story = {
  args: { value: 0 },
};

// PR の命令か SP（青の枠だけ）
export const Register: Story = {
  args: { value: 0x6300, register: true },
};

// 「PR へ」「SP へ」で追っているレジスタ（青の枠と地）
export const Focused: Story = {
  args: { value: 0x6300, register: true, focused: true },
};

// 直前の書き込み（オレンジの枠と地）
export const Written: Story = {
  args: { value: 0x0041, written: true },
};

// 0 を書いた直後。0 でも直前の書き込みの見た目にする
export const WrittenZero: Story = {
  args: { value: 0, written: true },
};

// PUSH の直後で、SP の番地が直前の書き込み。枠は青、地はオレンジ
export const RegisterWritten: Story = {
  args: { value: 0x0003, register: true, written: true },
};

// 「SP へ」で追っていて、PUSH した直後。追っているほうが勝ち、地は青
export const FocusedWritten: Story = {
  args: { value: 0x0003, register: true, focused: true, written: true },
};

// SP が 0 のワードを指している（青の枠、文字は薄いまま）
export const RegisterZero: Story = {
  args: { value: 0, register: true },
};

// 名前の表示: PR が指すワード（青の枠と左上の「PR」）
export const Labeled: Story = {
  args: { value: 0x6300, register: true, label: "PR" },
};

// 名前の表示: 追っている SP
export const LabeledFocused: Story = {
  args: { value: 0x0012, register: true, focused: true, label: "SP" },
};

// PR と SP が同じ番地を指す（名前を並べる）
export const LabeledBoth: Story = {
  args: { value: 0x8100, register: true, label: "PR SP" },
};
