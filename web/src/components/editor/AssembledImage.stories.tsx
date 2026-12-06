import type { Meta, StoryObj } from "@storybook/react-vite";
import { AssembledImage } from "#/components/editor/AssembledImage";
import { TICK_BUILD } from "#/stories/tickProgram";

// 画面のデザインの「コンポーネント集: エディタの画面」の「イメージの行」と、段階 4a のイメージ。docs/design/basic/frontend.md 3.7 節。
// 12px の等幅、行の高さ 20px。ワードは gray-900、@ の行と注釈は gray-500。

const meta = {
  title: "Editor/AssembledImage",
  component: AssembledImage,
  parameters: { layout: "padded" },
  args: { image: "" },
  decorators: [
    (Story) => (
      <div className="w-90 rounded-lg border border-gray-200 bg-white">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AssembledImage>;

export default meta;

type Story = StoryObj<typeof meta>;

// コンポーネント集の 4 行
export const FewLines: Story = {
  args: { image: ["// tick.cas をアセンブルした。99 ワード", "@0010", "1220  // 0010: BOOT    LAD   GR2,0", "0000", ""].join("\n") },
};

// デザインの段階 4a: tick.cas。高さの上限 360px でスクロールし、長い行は横にスクロールする
export const Tick: Story = {
  args: { image: TICK_BUILD.image ?? "" },
};
