import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { DUMP_ROW_HEIGHT } from "#/components/memory/MemoryDump";
import { inRange } from "#/viewModel/address";
import { hexWord } from "#/viewModel/format";
import { DUMP_COLUMNS } from "#/viewModel/memoryPanel";

// メモリのダンプのスクロールと番地の欄（docs/design/basic/frontend.md 2.3 節、detail/frontend.md 3.7 節）。MemoryPanel から使う。
// - ダンプは 0000〜FFFF を縦にスクロールして見る。描くのは、見えている 8 行と前後の数行だけ。
// - 番地の欄は、いちばん上に見えている行の番地を出す。番地を打つと、その番地を含む行がいちばん上に来るまでスクロールする。
//   打った番地が見えているあいだは、打ったままにする（打っている途中で書き換えない）。
// - 追う番地（follow）が変わって見えている範囲から出たら、その番地を含む行をいちばん上にする。
//   値が変わったときだけ見るので、追っている間に手でスクロールしても引き戻さない。

/** 見えている行の数。スクロールする箱の高さ（h-72 = 列の見出しと 8 行）と合わせる。 */
const VISIBLE_ROWS = 8;
/** 見えている行の前後に余分に描く行の数。速くスクロールしたときに空白が見えないようにする。 */
const OVERSCAN = 4;
/** ダンプの行の数（64K ワード ÷ 8）。 */
export const TOTAL_ROWS = 0x10000 / DUMP_COLUMNS;

/** 16 進 4 桁以内として読めれば番地、読めなければ undefined。 */
function parseAddress(text: string): number | undefined {
  return /^[0-9A-Fa-f]{1,4}$/.test(text) ? parseInt(text, 16) : undefined;
}

/** 番地を含む行の番号（0〜TOTAL_ROWS - 1）。 */
function rowOf(address: number): number {
  return (address & 0xffff) >> 3;
}

/** 番地が、いちばん上の行から見えている行の中にあるか。 */
function isVisible(address: number, top: number): boolean {
  return inRange(address, top * DUMP_COLUMNS, VISIBLE_ROWS * DUMP_COLUMNS);
}

export type MemoryScroll = {
  /** スクロールする箱に付ける ref。 */
  scroller: RefObject<HTMLDivElement | null>;
  /** スクロールする箱の onScroll。 */
  onScroll: () => void;
  /** 描く行の範囲（first 以上 last 未満）。見えている行と前後の数行。 */
  first: number;
  last: number;
  /** 番地の欄の文字列。 */
  text: string;
  /** 番地の欄が番地として読めないとき true。 */
  invalid: boolean;
  /** 番地の欄に打ったとき。番地として読めれば、その番地を含む行をいちばん上にする。 */
  typeAddress: (text: string) => void;
  /** 番地を含む行をいちばん上にする（最後のほうの行は、いちばん下までで止まる）。 */
  scrollTo: (address: number) => void;
};

/** @param follow 追う番地。追っていなければ undefined。 @param active 表示されているか。hidden から戻ったときにスクロール位置を保つ。 */
export function useMemoryScroll(follow: number | undefined, active = true): MemoryScroll {
  // いちばん上に見えている行の番号。スクロールの位置から決まる
  const [top, setTop] = useState(0);
  const [text, setText] = useState(hexWord(0));
  const scroller = useRef<HTMLDivElement>(null);
  const savedScrollTop = useRef(0);
  const prevFollow = useRef<number | undefined>(undefined);
  const pendingFollow = useRef(false);

  const scrollTo = (address: number) => {
    const next = rowOf(address) * DUMP_ROW_HEIGHT;
    savedScrollTop.current = next;
    if (active && scroller.current !== null) {
      scroller.current.scrollTop = next;
      savedScrollTop.current = scroller.current.scrollTop;
    }
  };

  const onScroll = () => {
    if (!active || scroller.current === null) {
      return;
    }
    savedScrollTop.current = scroller.current.scrollTop;
    const row = Math.min(TOTAL_ROWS - 1, Math.max(0, Math.floor(scroller.current.scrollTop / DUMP_ROW_HEIGHT)));
    setTop(row);
    const typed = parseAddress(text);
    if (typed === undefined || !isVisible(typed, row)) {
      setText(hexWord(row * DUMP_COLUMNS));
    }
  };

  const typeAddress = (value: string) => {
    setText(value);
    const address = parseAddress(value);
    if (address !== undefined) {
      scrollTo(address);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: 手でスクロールしたときに引き戻さないため top を入れない。scrollTo は ref だけを使う
  useLayoutEffect(() => {
    const followChanged = prevFollow.current !== follow;
    prevFollow.current = follow;
    if (!active) {
      if (followChanged && follow !== undefined) {
        pendingFollow.current = true;
      }
      return;
    }
    if (scroller.current !== null && scroller.current.scrollTop !== savedScrollTop.current) {
      scroller.current.scrollTop = savedScrollTop.current;
    }
    if ((followChanged || pendingFollow.current) && follow !== undefined && !isVisible(follow, top)) {
      pendingFollow.current = false;
      scrollTo(follow);
    }
    // top は入れない（手でスクロールしたときに引き戻さないため）
  }, [follow, active]);

  return {
    scroller,
    onScroll,
    first: Math.max(0, top - OVERSCAN),
    last: Math.min(TOTAL_ROWS, top + VISIBLE_ROWS + OVERSCAN),
    text,
    invalid: parseAddress(text) === undefined,
    typeAddress,
    scrollTo,
  };
}
