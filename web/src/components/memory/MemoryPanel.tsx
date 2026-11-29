import { useLayoutEffect, useRef, useState } from "react";
import { useSim } from "../../hooks/useSim";
import { hexWord } from "../../sim/format";
import { instructionLength } from "../../sim/instruction";
import { latestWrites } from "../../sim/trace";
import { Button } from "../common/Button";
import { TextInput } from "../common/TextInput";
import { ToggleButton } from "../common/ToggleButton";
import type { FocusedRegister } from "../register/RegisterPanel";
import { DeviceRegisters } from "./DeviceRegisters";
import { DUMP_COLUMNS, DUMP_ROW_HEIGHT, type DumpRow, MemoryDump } from "./MemoryDump";
import { MemoryLegend } from "./MemoryLegend";
import { STACK_WORDS, type StackWord, StackView } from "./StackView";

// メモリのパネル（画面のデザインの段階 3 の「メモリ」）。
// 上に番地の欄、「PR へ」「SP へ」、強調の凡例。中にメモリのダンプ。下にスタックと装置レジスタ。
// 決まりは docs/design/frontend.md 4.3 節:
// - ダンプは 0000〜FFFF を縦にスクロールして見る。描くのは、見えている 8 行と前後の数行だけ（3.7 節）。
// - 番地の欄は、いちばん上に見えている行の番地を出す。番地を打つと、その番地を含む行がいちばん上に来るまでスクロールする。
// - 「PR へ」「SP へ」は、そのレジスタを含む行をいちばん上にし、以後も追う。値が変わって見えている範囲から出たら、
//   その値を含む行をいちばん上にし直す。追っている間も手でスクロールしてよい（値が変わるまでは戻さない）。
//   同じボタンをもう一度押すか、番地を打つと追うのをやめる。
// - 「VTB へ」（段階 2 から）は、VTB を含む行をいちばん上にするだけで、追わない。番地を打ったときと同じく、追うのをやめる。
// - PR の命令（命令の長さの分。不正命令なら 1 ワード）と SP の番地を青の枠に、追っているほうは地も青にする。
//   PR、SP、VTB が指す番地には、枠の左上に名前を載せる。
//   直前の書き込み（最新のトレースの命令の行の MW）はオレンジにする（見た目の重なり方は MemoryWord.tsx）。
// - ベクタ表（VTB から 16 ワード）の地を青にする。ほかの強調と重なったら、そちらの見た目にする。
// フォーカスはレジスタのパネルと分け合うので、上（Screen）で持ち、props で受け取る。
// 値は SimContext の SimView から読み、描く行の番地だけを peekMemory で読む（3.7 節）。
// 中の部品（MemoryDump、StackView など）は、読んだ値と強調を props で受け取る。

/** 見えている行の数。スクロールする箱の高さ（h-72 = 列の見出しと 8 行）と合わせる。 */
const VISIBLE_ROWS = 8;
/** 見えている行の前後に余分に描く行の数。速くスクロールしたときに空白が見えないようにする。 */
const OVERSCAN = 4;
/** ダンプの行の数（64K ワード ÷ 8）。 */
const TOTAL_ROWS = 0x10000 / DUMP_COLUMNS;
/** ベクタ表のワードの数（ベクタ 0〜15。CPU 仕様 2.4 節）。 */
const VECTOR_WORDS = 16;
/** 段階 1 の装置レジスタ。 */
const DEVICES = [{ address: 0xff01, note: "電源。書くと電源オフ" }] as const;

/** 16 進 4 桁以内として読めれば番地、読めなければ undefined。 */
function parseAddress(text: string): number | undefined {
  return /^[0-9A-Fa-f]{1,4}$/.test(text) ? parseInt(text, 16) : undefined;
}

/** 番地を含む行の番号（0〜TOTAL_ROWS - 1）。 */
function rowOf(address: number): number {
  return (address & 0xffff) >> 3;
}

/** 番地が start から count ワードの中にあるか（16 ビットで回り込む）。 */
function inRange(address: number, start: number, count: number): boolean {
  return ((address - start) & 0xffff) < count;
}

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
  // いちばん上に見えている行の番号。スクロールの位置から決まる
  const [top, setTop] = useState(0);
  const [text, setText] = useState(hexWord(0));
  const scroller = useRef<HTMLDivElement>(null);

  /** 行がいちばん上に来るまでスクロールする（最後のほうの行は、いちばん下までで止まる）。 */
  const scrollToRow = (row: number) => {
    if (scroller.current !== null) {
      scroller.current.scrollTop = row * DUMP_ROW_HEIGHT;
    }
  };

  const onScroll = () => {
    if (scroller.current === null) {
      return;
    }
    const row = Math.min(TOTAL_ROWS - 1, Math.max(0, Math.floor(scroller.current.scrollTop / DUMP_ROW_HEIGHT)));
    setTop(row);
    // 番地の欄は、打った番地が見えているあいだは打ったままにする（打っている途中で書き換えない）
    const typed = parseAddress(text);
    if (typed === undefined || !inRange(typed, row * DUMP_COLUMNS, VISIBLE_ROWS * DUMP_COLUMNS)) {
      setText(hexWord(row * DUMP_COLUMNS));
    }
  };

  // 追っているレジスタの値が変わって見えている範囲から出たら、その値を含む行をいちばん上にする。
  // 値が変わったときだけ見るので、追っている間に手でスクロールしても引き戻さない
  const target = focused === "PR" ? PR : focused === "SP" ? SP : undefined;
  useLayoutEffect(() => {
    if (target !== undefined && !inRange(target, top * DUMP_COLUMNS, VISIBLE_ROWS * DUMP_COLUMNS)) {
      scrollToRow(rowOf(target));
    }
    // top は入れない（手でスクロールしたときに引き戻さないため）
  }, [target]);

  const jumpTo = (register: FocusedRegister) => {
    if (focused === register) {
      onFocusChange(undefined);
      return;
    }
    scrollToRow(rowOf(register === "PR" ? PR : SP));
    onFocusChange(register);
  };

  /** VTB を含む行をいちばん上にする。追わない。 */
  const jumpToVTB = () => {
    scrollToRow(rowOf(VTB));
    onFocusChange(undefined);
  };

  const changeText = (value: string) => {
    setText(value);
    onFocusChange(undefined);
    const address = parseAddress(value);
    if (address !== undefined) {
      scrollToRow(rowOf(address));
    }
  };

  const prLength = Math.max(1, instructionLength(machine.peekMemory(PR)));
  // 直前の書き込み。トラップの行なら、積んだ 4 ワード
  const written = new Set(latestWrites(view.getTrace()));
  const read = (address: number) => {
    const isPR = inRange(address, PR, prLength);
    const isSP = address === SP;
    // 名前は、そのレジスタが指す番地（PR は命令の 1 ワード目、VTB はベクタ表の先頭）にだけ載せる
    const names = [address === PR && "PR", isSP && "SP", address === VTB && "VTB"].filter((name) => name !== false);
    return {
      address,
      value: machine.peekMemory(address),
      label: names.length > 0 ? names.join(" ") : undefined,
      register: isPR || isSP,
      focused: (focused === "PR" && isPR) || (focused === "SP" && isSP),
      written: written.has(address),
      vector: inRange(address, VTB, VECTOR_WORDS),
    };
  };

  // 描く行: 見えている行と前後の OVERSCAN 行
  const first = Math.max(0, top - OVERSCAN);
  const last = Math.min(TOTAL_ROWS, top + VISIBLE_ROWS + OVERSCAN);
  const rows: DumpRow[] = Array.from({ length: last - first }, (_, r) => {
    const base = (first + r) * DUMP_COLUMNS;
    return { base, words: Array.from({ length: DUMP_COLUMNS }, (_, c) => read(base + c)) };
  });
  const stack: StackWord[] = Array.from({ length: STACK_WORDS }, (_, i) => {
    const address = (SP + i) & 0xffff;
    return { offset: i, address, value: machine.peekMemory(address), written: written.has(address) };
  });
  const devices = DEVICES.map((device) => ({ ...device, value: machine.peekMemory(device.address) }));

  return (
    <section aria-labelledby="memory-heading" className="rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-200 px-3.5 py-2.5">
        <h2 id="memory-heading" className="m-0 text-sm font-semibold text-gray-900">
          メモリ
        </h2>
        <TextInput label="番地" mono value={text} onChange={changeText} invalid={parseAddress(text) === undefined} className="w-16" />
        <div className="flex gap-1">
          <ToggleButton pressed={focused === "PR"} onClick={() => jumpTo("PR")}>
            PR へ
          </ToggleButton>
          <ToggleButton pressed={focused === "SP"} onClick={() => jumpTo("SP")}>
            SP へ
          </ToggleButton>
          <Button size="small" onClick={jumpToVTB}>
            VTB へ
          </Button>
        </div>
        <div className="ml-auto">
          <MemoryLegend />
        </div>
      </div>

      {/* 縦は列の見出しと 8 行の高さでスクロールする。狭いときは横にもスクロールする */}
      <div className="px-3.5 pt-2 pb-1">
        <div ref={scroller} onScroll={onScroll} className="h-72 overflow-auto">
          <MemoryDump rows={rows} before={first} after={TOTAL_ROWS - last} />
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 border-t border-gray-200 px-3.5 pt-2.5 pb-3.5">
        <div className="min-w-0 grow basis-55">
          <StackView words={stack} />
        </div>
        <div className="min-w-0 grow basis-65">
          <DeviceRegisters devices={devices} />
        </div>
      </div>
    </section>
  );
}
