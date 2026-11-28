import type { Meta, StoryObj } from "@storybook/react-vite";
import { SimContext } from "../hooks/useSim";
import { type FakeState, fakeSim } from "../stories/fakeSim";
import { type FocusedRegister, RegisterPanel } from "./RegisterPanel";

// 画面のデザインの段階 1 の「レジスタ」と、コンポーネント集の「レジスタ」の状態。
// 作り物の SimView で描く（docs/design/frontend.md 4.8 節）。
// 変わった値は、トレースの最新の命令の行と 1 つ前の命令の行を比べて決まる（docs/design/frontend.md 1.4 節）。
// focused は、メモリのパネルで「PR へ」「SP へ」を押した状態。
type Args = { state: FakeState; focused?: FocusedRegister };

const GR0 = "0000,0000,0000,0000,0000,0000,0000,0000";

const meta = {
  title: "Panels/RegisterPanel",
  args: { state: {} },
  argTypes: { focused: { control: "inline-radio", options: [undefined, "PR", "SP"] } },
  render: ({ state, focused }) => (
    <SimContext value={fakeSim(state)}>
      <div className="max-w-80">
        <RegisterPanel focused={focused} />
      </div>
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: CPA GR1,GR3 を実行した後。FR と ZF だけが変わった。メモリのパネルで「PR へ」を押している
export const Default: Story = {
  args: {
    focused: "PR",
    state: {
      PR: 0x0018,
      GR: [0x0000, 0x0008, 0x0003, 0x0008, 0, 0, 0, 0],
      FR: 0x01,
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

// リセットの直後。トレースがないので、何も強調しない
export const Reset: Story = {};

// 1 命令だけ実行した。比べる前の命令の行がないので、何も強調しない
export const FirstInstruction: Story = {
  args: {
    state: {
      PR: 0x0012,
      GR: [0, 0x0005, 0, 0, 0, 0, 0, 0],
      trace: ["#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-"],
    },
  },
};

// GR1 が変わった（コンポーネント集の「直前に変わった」）
export const GRChanged: Story = {
  args: {
    state: {
      PR: 0x0014,
      GR: [0, 0x0008, 0, 0, 0, 0, 0, 0],
      trace: [
        "#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#2 PR=0012 IW=1210,0008 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
      ],
    },
  },
};

// デザインと同じ状態で、どのレジスタにもフォーカスがない
export const NoFocus: Story = {
  args: { ...Default.args, focused: undefined },
};

// 「SP へ」を押している
export const SPFocused: Story = {
  args: { ...Default.args, focused: "SP" },
};

// PUSH で SP が 1 減った。SP には 10 進を添えない。「SP へ」を押していても、変わった値はアクセントカラー
export const SPChanged: Story = {
  args: {
    focused: "SP",
    state: {
      PR: 0x0014,
      SP: 0xdfff,
      trace: [
        `#1 PR=0010 IW=1200,0000 GR=${GR0} SP=E000 FR=00 MW=-`,
        `#2 PR=0012 IW=7000,0000 GR=${GR0} SP=DFFF FR=00 MW=DFFF:0000`,
      ],
    },
  },
};

// 符号付き 10 進: 負の数と境界の値（0x7FFF、0x8000、0xFFFF）。トレースはないので強調しない
export const SignedValues: Story = {
  args: {
    state: { PR: 0x0020, SP: 0xdffe, GR: [0x7fff, 0x8000, 0xffff, 0x0001, 0xfffe, 0x1234, 0xabcd, 0x0000], FR: 0x02 },
  },
};

// 桁あふれで OF と SF が立ち、ZF が下りた（変わったビットが複数）
export const FlagsChanged: Story = {
  args: {
    state: {
      PR: 0x0034,
      GR: [0, 0x8000, 0, 0, 0, 0, 0, 0],
      FR: 0x06,
      trace: [
        "#1 PR=0030 IW=1210,7FFF GR=0000,7FFF,0000,0000,0000,0000,0000,0000 SP=E000 FR=01 MW=-",
        "#2 PR=0032 IW=3010,0001 GR=0000,8000,0000,0000,0000,0000,0000,0000 SP=E000 FR=06 MW=-",
      ],
    },
  },
};

// FR は 1 のまま変わらない（値は 1 だが強調しない）
export const FlagsUnchanged: Story = {
  args: {
    state: {
      PR: 0x0034,
      FR: 0x01,
      trace: [`#1 PR=0030 IW=1200,0000 GR=${GR0} SP=E000 FR=01 MW=-`, `#2 PR=0032 IW=1200,0000 GR=${GR0} SP=E000 FR=01 MW=-`],
    },
  },
};

// 電源オフ。最後の停止の行は飛ばし、その前の 2 つの命令の行を比べる（ST GR0,#FF01 は GR を変えない）
export const PowerOff: Story = {
  args: {
    state: {
      haltReason: 1,
      PR: 0x0022,
      GR: [0x0000, 0x0008, 0, 0, 0, 0, 0, 0],
      trace: [
        "#7 PR=001A IW=1200,0001 GR=0001,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#8 PR=001E IW=1200,0000 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#9 PR=0020 IW=1100,FF01 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=FF01:0000",
        "HALT POWEROFF",
      ],
    },
  },
};
