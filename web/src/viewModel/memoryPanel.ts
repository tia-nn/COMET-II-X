// メモリのパネルに出す値と強調（docs/design/detail/frontend.md 2.4 節、basic/frontend.md 2.3 節）。React に依存しない。
// - ダンプは、描く行（first から last の手前まで）だけを peekMemory で読む（3.7 節）。どの行を描くかはスクロール（useMemoryScroll.ts）が決める。
// - ワードの強調は memoryMarks.ts。直前の書き込みは、最新のトレースの行の書き込み（トラップの行なら積んだ 4 ワード）。
// - スタックは SP から 8 ワード。装置レジスタはタイマーと電源。
// - 割り込みの要求は、出ているものと、最新のステップで受け付けたもの（requested: false）だけを、ベクタの順に並べる。

import type { DeviceRegister, InterruptRequest } from "#/components/memory/DeviceRegisters";
import type { DumpRow } from "#/components/memory/MemoryDump";
import type { StackWord } from "#/components/memory/StackView";
import type { SimView } from "#/sim/types";
import { instructionWords } from "#/viewModel/instruction";
import { type MemoryMarkSource, memoryMarks } from "#/viewModel/memoryMarks";
import type { FocusedRegister } from "#/viewModel/registerPanel";
import { latestInterrupt, latestWrites, vectorName } from "#/viewModel/trace";

/** ダンプの 1 行のワード数（列の見出しの +0〜+7）。 */
export const DUMP_COLUMNS = 8;
/** スタックに SP から並べるワードの数。 */
export const STACK_WORDS = 8;

/** 装置レジスタ（段階 3）。説明は固定。 */
const DEVICES = [
  { address: 0xff00, note: "タイマー" },
  { address: 0xff01, note: "電源。書くと電源オフ" },
] as const;

/** 割り込みのベクタ（CPU 仕様 2.4 節）。 */
const INTERRUPT_VECTORS = [8, 9, 10, 11, 12, 13, 14, 15] as const;

/** 画面だけの状態。 */
export type MemoryPanelInput = {
  /** 描く最初の行の番号（行 n の先頭の番地は n × 8）。 */
  first: number;
  /** 描く最後の行の次の番号。 */
  last: number;
  /** 追っているレジスタ。 */
  focused: FocusedRegister | undefined;
};

export type MemoryPanelViewModel = {
  rows: DumpRow[];
  stack: StackWord[];
  devices: DeviceRegister[];
  interrupts: InterruptRequest[];
};

export function memoryPanelViewModel(view: SimView, { first, last, focused }: MemoryPanelInput): MemoryPanelViewModel {
  const machine = view.getMachine();
  const { pr, sp, vtb } = machine;
  const trace = view.getTrace();
  const written = new Set(latestWrites(trace));
  const source: MemoryMarkSource = { pr, prWords: instructionWords(view.peekMemory(pr)), sp, vtb, focused, written };
  const rows: DumpRow[] = Array.from({ length: Math.max(0, last - first) }, (_, r) => {
    const base = (first + r) * DUMP_COLUMNS;
    return {
      base,
      words: Array.from({ length: DUMP_COLUMNS }, (_, c) => {
        const address = base + c;
        return { address, value: view.peekMemory(address), ...memoryMarks(address, source) };
      }),
    };
  });
  const stack: StackWord[] = Array.from({ length: STACK_WORDS }, (_, i) => {
    const address = (sp + i) & 0xffff;
    return { offset: i, address, value: view.peekMemory(address), written: written.has(address) };
  });
  const devices: DeviceRegister[] = DEVICES.map((device) => ({
    ...device,
    value: view.peekMemory(device.address),
    written: written.has(device.address),
  }));
  const accepted = latestInterrupt(trace);
  const interrupts: InterruptRequest[] = INTERRUPT_VECTORS.flatMap((vector) => {
    const requested = (machine.irqRequests & (1 << vector)) !== 0;
    return requested || vector === accepted ? [{ vector, name: vectorName(vector), requested }] : [];
  });
  return { rows, stack, devices, interrupts };
}
