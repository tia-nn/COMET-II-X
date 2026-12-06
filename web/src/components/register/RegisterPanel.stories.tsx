import type { Meta, StoryObj } from "@storybook/react-vite";
import { type FocusedRegister, RegisterPanel } from "#/components/register/RegisterPanel";
import { SimContext } from "#/hooks/useSim";
import { type FakeState, fakeSim } from "#/stories/fakeSim";

// 画面のデザインの段階 3 の「レジスタ」と、コンポーネント集の「レジスタ」の状態。
// 作り物の SimView で描く（docs/design/detail/frontend.md 5.2 節）。
// 変わった値は、今の値と、最新のステップを実行する前の値（state.before。detail/frontend.md 3.8 節）を比べて決まる（basic/frontend.md 2.2 節）。
// before で省略したレジスタは、今の値と同じ（変わっていない）。before を省略すると、比べるものがなく何も強調しない。
// focused は、メモリのパネルで「PR へ」「SP へ」を押した状態。
type Args = { state: FakeState; focused?: FocusedRegister };

const meta = {
  title: "Register/RegisterPanel",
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
      before: { fr: 0x00 },
    },
  },
};

// リセットの直後。前の値がないので、何も強調しない
export const Reset: Story = {};

// 1 命令だけ実行した。前の値がまだない（命令の行が 2 つない）ので、何も強調しない
export const FirstInstruction: Story = {
  args: {
    state: { PR: 0x0012, GR: [0, 0x0005, 0, 0, 0, 0, 0, 0] },
  },
};

// GR1 が変わった（コンポーネント集の「直前に変わった」）
export const GRChanged: Story = {
  args: {
    state: {
      PR: 0x0014,
      GR: [0, 0x0008, 0, 0, 0, 0, 0, 0],
      before: { gr: [0, 0x0005, 0, 0, 0, 0, 0, 0] },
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
    state: { PR: 0x0014, SP: 0xdfff, before: { sp: 0xe000 } },
  },
};

// 符号付き 10 進: 負の数と境界の値（0x7FFF、0x8000、0xFFFF）。前の値がないので強調しない
export const SignedValues: Story = {
  args: {
    state: { PR: 0x0020, SP: 0xdffe, GR: [0x7fff, 0x8000, 0xffff, 0x0001, 0xfffe, 0x1234, 0xabcd, 0x0000], FR: 0x02 },
  },
};

// 桁あふれで OF と SF が立ち、ZF が下りた（変わったビットが複数）。GR1 も 7FFF から 8000 へ
export const FlagsChanged: Story = {
  args: {
    state: {
      PR: 0x0034,
      GR: [0, 0x8000, 0, 0, 0, 0, 0, 0],
      FR: 0x06,
      before: { gr: [0, 0x7fff, 0, 0, 0, 0, 0, 0], fr: 0x01 },
    },
  },
};

// FR は 1 のまま変わらない（値は 1 だが強調しない）
export const FlagsUnchanged: Story = {
  args: {
    state: { PR: 0x0034, FR: 0x01, before: { fr: 0x01 } },
  },
};

// 電源オフ。停止の行は飛ばすので、前の値は最後の命令（ST GR0,#FF01）の前。ST は GR を変えないので、何も強調しない
export const PowerOff: Story = {
  args: {
    state: {
      haltReason: 1,
      PR: 0x0022,
      GR: [0x0000, 0x0008, 0, 0, 0, 0, 0, 0],
      before: {},
    },
  },
};

// 段階 2: 制御レジスタに値を入れた（前にあった段階 2 のデザインと同じ KSP = D000）。VTB は下位 4 ビットが 0 の境界の値
export const ControlRegisters: Story = {
  args: {
    state: { PR: 0x0040, SP: 0xcffc, KSP: 0xd000, VTB: 0xfff0, DSP: 0xffff },
  },
};

// 段階 2: STC GR1,KSP（IW=9112）で KSP を 0000 から D000 へ書いた直後。KSP だけ変わった値の色にし、VTB と DSP はそのまま
export const AfterStcKsp: Story = {
  args: {
    state: {
      PR: 0x0004,
      GR: [0, 0xd000, 0, 0, 0, 0, 0, 0],
      KSP: 0xd000,
      VTB: 0x0100,
      before: { ksp: 0x0000 },
    },
  },
};

// 段階 2: ユーザーモードの SVC 1 でトラップ 4 へ進入した直後（シミュレータ仕様 2.3 節の例）。
// SP は KSP の D000 から 4 ワード積んで CFFC、PL は 1 → 0。前の値は SVC を実行した後（トラップの前）。GR は変わらない
export const AfterTrap: Story = {
  args: {
    state: {
      PR: 0x0040,
      SP: 0xcffc,
      GR: [0, 0x0041, 0, 0, 0, 0, 0, 0],
      FR: 0x00,
      KSP: 0xd000,
      before: { sp: 0xe000, fr: 0x10 },
    },
  },
};

// トラップの後、ハンドラの最初の命令で GR2 を書いた。前の値はトラップの後なので、SP と FR は変わっておらず、GR2 だけ
export const AfterTrapHandler: Story = {
  args: {
    state: {
      PR: 0x0042,
      SP: 0xcffc,
      GR: [0, 0x0041, 0x0007, 0, 0, 0, 0, 0],
      FR: 0x00,
      KSP: 0xd000,
      before: { gr: [0, 0x0041, 0, 0, 0, 0, 0, 0] },
    },
  },
};

// IRET でユーザーモードへ戻った。SP は DFFC から E000 へ、PL は 0 → 1
export const AfterIret: Story = {
  args: {
    state: { PR: 0x0100, SP: 0xe000, FR: 0x10, before: { sp: 0xdffc, fr: 0x00 } },
  },
};
