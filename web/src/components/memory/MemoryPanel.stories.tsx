import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SimContext } from "../../hooks/useSim";
import { type FakeState, fakeSim } from "../../stories/fakeSim";
import { MemoryPanel } from "./MemoryPanel";
import type { FocusedRegister } from "../RegisterPanel";

// 画面のデザインの段階 1 の「メモリ」と、コンポーネント集の「メモリのセル」「値の一覧（スタック、装置レジスタ）」の状態。
// 作り物の SimView で描く（docs/design/frontend.md 4.8 節）。
// focused は、最初に「PR へ」「SP へ」を押した状態。story の中でもボタンと番地の欄を操作できる。
// 直前の書き込みは、トレースの最新の命令の行の MW から決まる（docs/design/frontend.md 1.4 節）。
type Args = { state: FakeState; focused?: FocusedRegister };

const GR0 = "0000,0000,0000,0000,0000,0000,0000,0000";

/** 番地と値の並びから、作り物のメモリを作る。 */
function memoryOf(...blocks: [number, readonly number[]][]): Map<number, number> {
  const memory = new Map<number, number>();
  for (const [start, words] of blocks) {
    words.forEach((w, i) => memory.set((start + i) & 0xffff, w));
  }
  return memory;
}

// デザインの add.mem（5 + 3 = 8 を確かめる）
const ADD = [0x1210, 0x0005, 0x1220, 0x0003, 0x2412, 0x1230, 0x0008, 0x4413, 0x6300, 0x001e, 0x1200, 0x0001, 0x6400, 0x0020, 0x1200, 0x0000, 0x1100, 0xff01];

function Panel({ initial }: { initial?: FocusedRegister }) {
  const [focused, setFocused] = useState(initial);
  return <MemoryPanel focused={focused} onFocusChange={setFocused} />;
}

const meta = {
  title: "Memory/MemoryPanel",
  args: { state: {} },
  argTypes: { focused: { control: "inline-radio", options: [undefined, "PR", "SP"] } },
  render: ({ state, focused }) => (
    <SimContext value={fakeSim(state)}>
      <div className="max-w-240">
        {/* focused を変えたら作り直す */}
        <Panel key={focused ?? "none"} initial={focused} />
      </div>
    </SimContext>
  ),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

// デザインと同じ: add.mem で CPA GR1,GR3 まで実行した後。「PR へ」を押していて、PR の JZE OK（2 ワード）が青の枠と地になる。
// 書き込みはまだないので、直前の書き込みはない。スタックは SP = E000 から 8 ワード
export const Default: Story = {
  args: {
    focused: "PR",
    state: {
      PR: 0x0018,
      GR: [0x0000, 0x0008, 0x0003, 0x0008, 0, 0, 0, 0],
      FR: 0x01,
      memory: memoryOf([0x0010, ADD]),
      trace: [
        "#4 PR=0015 IW=1230,0008 GR=0000,0008,0003,0008,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
        "#5 PR=0017 IW=4413 GR=0000,0008,0003,0008,0000,0000,0000,0000 SP=E000 FR=01 MW=-",
      ],
    },
  },
};

// リセット直後で何も開いていない。メモリはすべて 0（薄く出す）。PR = 0010 の 0000 は NOP（1 ワード）
export const Reset: Story = {};

// PR に不正命令（OP が 90）がある。命令の長さは 0 だが、PR の 1 ワードだけを強調する
export const IllegalAtPR: Story = {
  args: {
    focused: "PR",
    state: { PR: 0x0010, memory: memoryOf([0x0010, [0x9000, 0x1234]]) },
  },
};

// ST GR1,#0013 で、PR の命令の直後のワードを書いた。直前の書き込みはアクセントカラー
export const LastWrite: Story = {
  args: {
    state: {
      PR: 0x0012,
      GR: [0, 0x0041, 0, 0, 0, 0, 0, 0],
      memory: memoryOf([0x0010, [0x1110, 0x0013, 0x0041]]),
      trace: ["#1 PR=0010 IW=1110,0013 GR=0000,0041,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=0013:0041"],
    },
  },
};

// PR の命令のワードに書いた（自分を書き換えた）。追っていないので、枠は青（PR）、地はオレンジ（直前の書き込み）
export const WriteOnPR: Story = {
  args: {
    state: {
      PR: 0x0012,
      memory: memoryOf([0x0010, [0x1100, 0x0012, 0x0000]]),
      trace: [`#1 PR=0010 IW=1100,0012 GR=${GR0} SP=E000 FR=00 MW=0012:0000`],
    },
  },
};

// PUSH を 3 回して SP = DFFD。「SP へ」で SP を含む行（DFF8）が先頭になる。
// 最後に積んだ DFFD は、ダンプでは追っている SP の見た目（青の枠と地）、スタックでは直前の書き込み（オレンジ）。SP+3 からは E000 より上（0）
export const Pushed: Story = {
  args: {
    focused: "SP",
    state: {
      PR: 0x0016,
      SP: 0xdffd,
      memory: memoryOf([0x0010, [0x7000, 0x0001, 0x7000, 0x0002, 0x7000, 0x0003]], [0xdffd, [0x0003, 0x0002, 0x0001]]),
      trace: [
        `#1 PR=0010 IW=7000,0001 GR=${GR0} SP=DFFF FR=00 MW=DFFF:0001`,
        `#2 PR=0012 IW=7000,0002 GR=${GR0} SP=DFFE FR=00 MW=DFFE:0002`,
        `#3 PR=0014 IW=7000,0003 GR=${GR0} SP=DFFD FR=00 MW=DFFD:0003`,
      ],
    },
  },
};

// CALL で戻り番地を積んだ。スタックは CALL と PUSH を区別しないので、戻り番地にも説明は付かない
export const Called: Story = {
  args: {
    state: {
      PR: 0x0030,
      SP: 0xdfff,
      memory: memoryOf([0x0010, [0x8000, 0x0030]], [0x0030, [0x8100]], [0xdfff, [0x0012]]),
      trace: [`#1 PR=0010 IW=8000,0030 GR=${GR0} SP=DFFF FR=00 MW=DFFF:0012`],
    },
  },
};

// メモリの終わり: SP = FFFC。ダンプはいちばん下（FFC0〜FFF8 の行）までスクロールし、FFF8 の行で終わる（回り込まない）。
// スタックは回り込み、SP+4 は 0000 になる
export const Wraparound: Story = {
  args: {
    focused: "SP",
    state: {
      PR: 0x0000,
      SP: 0xfffc,
      memory: memoryOf([0xfff8, [0x1111, 0x2222, 0x3333, 0x4444, 0x00aa, 0x00bb, 0x00cc, 0x00dd]], [0x0000, [0x1210, 0x0001, 0x5555]]),
    },
  },
};

// 文字の列: 下位 8 ビットを JIS X 0201 として出す。上位 8 ビットは無視する。
// 0x5C は「¥」、0x7E は「‾」、0xA1〜0xDF は半角カナ、制御文字と 0x7F〜0xA0、0xE0〜0xFF は「.」
export const Characters: Story = {
  args: {
    state: {
      PR: 0x0100,
      memory: memoryOf(
        [0x0000, [0x0041, 0x0042, 0x0043, 0x0020, 0x0061, 0x007a, 0x0030, 0x0039]],
        [0x0008, [0x005c, 0x007e, 0x007d, 0x0021, 0x0040, 0x005b, 0x005d, 0x007f]],
        [0x0010, [0x00a1, 0x00a6, 0x00b1, 0x00b2, 0x00dd, 0x00de, 0x00df, 0x00e0]],
        [0x0018, [0x0000, 0x0009, 0x000a, 0x001f, 0x0080, 0x00a0, 0x00ff, 0xff41]],
      ),
    },
  },
};

// 電源オフ: 最後の書き込みは電源（FF01）。ダンプとスタックには見えていないので、どこも強調しない。
// 装置レジスタの電源は、読むと 0
export const PowerOff: Story = {
  args: {
    focused: "PR",
    state: {
      haltReason: 1,
      PR: 0x0022,
      memory: memoryOf([0x0010, ADD]),
      trace: ["#9 PR=0020 IW=1100,FF01 GR=0000,0008,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=FF01:0000", "HALT POWEROFF"],
    },
  },
};
