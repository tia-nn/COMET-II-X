import { Button } from "#/components/common/Button";
import { Panel } from "#/components/common/Panel";
import { TextInput } from "#/components/common/TextInput";
import { ToggleButton } from "#/components/common/ToggleButton";
import { DeviceRegisters, type InterruptRequest } from "#/components/memory/DeviceRegisters";
import { DUMP_COLUMNS, type DumpRow, MemoryDump } from "#/components/memory/MemoryDump";
import { MemoryLegend } from "#/components/memory/MemoryLegend";
import { STACK_WORDS, StackView, type StackWord } from "#/components/memory/StackView";
import { TOTAL_ROWS, useMemoryScroll } from "#/components/memory/useMemoryScroll";
import type { FocusedRegister } from "#/components/register/RegisterPanel";
import { useSim } from "#/hooks/useSim";
import { instructionWords } from "#/sim/instruction";
import { type MemoryMarkSource, memoryMarks } from "#/sim/memoryMarks";
import { latestInterrupt, latestWrites, vectorName } from "#/sim/trace";

// メモリのパネル（画面のデザインの段階 3 の「メモリ」）。
// 上に番地の欄、「PR へ」「SP へ」、強調の凡例。中にメモリのダンプ。下にスタックと装置レジスタ。
// 決まりは docs/design/frontend.md 4.3 節:
// - ダンプは 0000〜FFFF を縦にスクロールして見る。描くのは、見えている 8 行と前後の数行だけ（3.7 節）。
// - 番地の欄は、いちばん上に見えている行の番地を出す。番地を打つと、その番地を含む行がいちばん上に来るまでスクロールする。
// - 「PR へ」「SP へ」は、そのレジスタを含む行をいちばん上にし、以後も追う。値が変わって見えている範囲から出たら、
//   その値を含む行をいちばん上にし直す。追っている間も手でスクロールしてよい（値が変わるまでは戻さない）。
//   同じボタンをもう一度押すか、番地を打つと追うのをやめる。
// - 「VTB へ」（段階 2 から）は、VTB を含む行をいちばん上にするだけで、追わない。番地を打ったときと同じく、追うのをやめる。
//   「画面へ」（E000）と「装置へ」（FF00）（段階 3 から）も同じ。
// - PR の命令（命令の長さの分。不正命令なら 1 ワード）と SP の番地を青の枠に、追っているほうは地も青にする。
//   PR、SP、VTB が指す番地には、枠の左上に名前を載せる。
//   直前の書き込み（最新のトレースの命令の行の MW）はオレンジにする（見た目の重なり方は MemoryWord.tsx）。
// - ベクタ表（VTB から 16 ワード）の地を青にする。ほかの強調と重なったら、そちらの見た目にする。
// フォーカスはレジスタのパネルと分け合うので、上（Screen）で持ち、props で受け取る。
// 値は SimContext の SimView から読み、描く行の番地だけを peekMemory で読む（3.7 節）。
// 中の部品（MemoryDump、StackView など）は、読んだ値と強調を props で受け取る。
// スクロールと番地の欄は useMemoryScroll.ts、ワードごとの強調は sim/memoryMarks.ts で決める。

/** 装置レジスタ（段階 3）。説明は固定（docs/design/frontend.md 4.3 節）。 */
const DEVICES = [
  { address: 0xff00, note: "タイマー" },
  { address: 0xff01, note: "電源。書くと電源オフ" },
] as const;

/** 割り込みのベクタ（CPU 仕様 2.4 節）。 */
const INTERRUPT_VECTORS = [8, 9, 10, 11, 12, 13, 14, 15] as const;

/** 「画面へ」「装置へ」で移る番地（ディスプレイの先頭とタイマー）。 */
const DISPLAY_ADDRESS = 0xe000;
const DEVICE_ADDRESS = 0xff00;

export type MemoryPanelProps = {
  /** 追っているレジスタ。なければ番地の欄の先頭番地のまま。 */
  focused?: FocusedRegister;
  /** 「PR へ」「SP へ」を押したとき、番地を入力したときに呼ぶ。追うのをやめるときは undefined。 */
  onFocusChange: (focused: FocusedRegister | undefined) => void;
};

export function MemoryPanel({ focused, onFocusChange }: MemoryPanelProps) {
  const { view } = useSim();
  const { machine } = view;
  const PR = machine.getPR();
  const SP = machine.getSP();
  const VTB = machine.getVTB();
  const scroll = useMemoryScroll(focused === "PR" ? PR : focused === "SP" ? SP : undefined);

  const jumpTo = (register: FocusedRegister) => {
    if (focused === register) {
      onFocusChange(undefined);
      return;
    }
    scroll.scrollTo(register === "PR" ? PR : SP);
    onFocusChange(register);
  };

  /** 番地を含む行をいちばん上にする。追わない（VTB へ、画面へ、装置へ）。 */
  const jumpOnce = (address: number) => {
    scroll.scrollTo(address);
    onFocusChange(undefined);
  };

  const changeText = (value: string) => {
    scroll.typeAddress(value);
    onFocusChange(undefined);
  };

  // 直前の書き込み。トラップの行なら、積んだ 4 ワード
  const written = new Set(latestWrites(view.getTrace()));
  const source: MemoryMarkSource = { pr: PR, prWords: instructionWords(machine.peekMemory(PR)), sp: SP, vtb: VTB, focused, written };
  const rows: DumpRow[] = Array.from({ length: scroll.last - scroll.first }, (_, r) => {
    const base = (scroll.first + r) * DUMP_COLUMNS;
    return {
      base,
      words: Array.from({ length: DUMP_COLUMNS }, (_, c) => {
        const address = base + c;
        return { address, value: machine.peekMemory(address), ...memoryMarks(address, source) };
      }),
    };
  });
  const stack: StackWord[] = Array.from({ length: STACK_WORDS }, (_, i) => {
    const address = (SP + i) & 0xffff;
    return { offset: i, address, value: machine.peekMemory(address), written: written.has(address) };
  });
  const devices = DEVICES.map((device) => ({ ...device, value: machine.peekMemory(device.address), written: written.has(device.address) }));
  // 割り込みの要求。出ているものと、最新のステップで受け付けたもの（薄くする）だけを並べる（4.3 節）
  const irq = machine.getIrqRequests();
  const accepted = latestInterrupt(view.getTrace());
  const interrupts: InterruptRequest[] = INTERRUPT_VECTORS.flatMap((vector) => {
    const requested = (irq & (1 << vector)) !== 0;
    return requested || vector === accepted ? [{ vector, name: vectorName(vector), requested }] : [];
  });

  return (
    <Panel
      title="メモリ"
      headerClassName="gap-x-3"
      actions={
        <>
          <TextInput label="番地" mono value={scroll.text} onChange={changeText} invalid={scroll.invalid} className="w-16" />
          <div className="flex gap-1">
            <ToggleButton pressed={focused === "PR"} onClick={() => jumpTo("PR")}>
              PR へ
            </ToggleButton>
            <ToggleButton pressed={focused === "SP"} onClick={() => jumpTo("SP")}>
              SP へ
            </ToggleButton>
            <Button size="small" onClick={() => jumpOnce(VTB)}>
              VTB へ
            </Button>
            <Button size="small" onClick={() => jumpOnce(DISPLAY_ADDRESS)}>
              画面へ
            </Button>
            <Button size="small" onClick={() => jumpOnce(DEVICE_ADDRESS)}>
              装置へ
            </Button>
          </div>
          <div className="ml-auto">
            <MemoryLegend />
          </div>
        </>
      }
    >
      {/* 縦は列の見出しと 8 行の高さでスクロールする。狭いときは横にもスクロールする */}
      <div className="px-3.5 pt-2 pb-1">
        <div ref={scroll.scroller} onScroll={scroll.onScroll} className="h-72 overflow-auto">
          <MemoryDump rows={rows} before={scroll.first} after={TOTAL_ROWS - scroll.last} />
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 border-t border-gray-200 px-3.5 pt-2.5 pb-3.5">
        <div className="min-w-0 grow basis-55">
          <StackView words={stack} />
        </div>
        <div className="min-w-0 grow basis-65">
          <DeviceRegisters devices={devices} interrupts={interrupts} />
        </div>
      </div>
    </Panel>
  );
}
