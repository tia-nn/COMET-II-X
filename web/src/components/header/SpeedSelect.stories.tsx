import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { SpeedSelect } from "#/components/header/SpeedSelect";
import type { Speed } from "#/sim/types";

const meta = {
  title: "Header/SpeedSelect",
  component: SpeedSelect,
  args: { speed: 10, onChange: fn() },
} satisfies Meta<typeof SpeedSelect>;

export default meta;

type Story = StoryObj<typeof meta>;

// 10 命令/秒
export const Default: Story = {};

export const Max: Story = {
  args: { speed: "max" },
};

// 選ぶと速さが変わる
export const Interactive: Story = {
  render: (args) => {
    const [speed, setSpeed] = useState<Speed>(10);
    return (
      <SpeedSelect
        speed={speed}
        onChange={(s) => {
          setSpeed(s);
          args.onChange(s);
        }}
      />
    );
  },
};
