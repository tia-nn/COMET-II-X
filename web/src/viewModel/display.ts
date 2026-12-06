// ディスプレイ（CPU 仕様 5.3 節、docs/design/basic/frontend.md 2.7 節）の文字を組み立てる。React に依存しない。

import { jisX0201Char } from "#/viewModel/format";

/** ディスプレイの先頭の番地。 */
export const DISPLAY_BASE = 0xe000;
/** 表示する桁と行の数。 */
export const DISPLAY_COLUMNS = 80;
export const DISPLAY_ROWS = 25;
/** 行の間隔（ワード）。 */
export const DISPLAY_STRIDE = 128;

/** 行 row、桁 column の番地。 */
export function displayAddress(row: number, column: number): number {
  return DISPLAY_BASE + row * DISPLAY_STRIDE + column;
}

/** 表示する 25 行の文字列（どれも 80 文字）。図形文字でない符号は空白にする。 */
export function displayLines(peekMemory: (address: number) => number): string[] {
  return Array.from({ length: DISPLAY_ROWS }, (_, row) => {
    let line = "";
    for (let column = 0; column < DISPLAY_COLUMNS; column++) {
      line += jisX0201Char(peekMemory(displayAddress(row, column)), " ");
    }
    return line;
  });
}

/** 桁の目盛りの 2 行。1 行目は 10 桁ごとに 10 の位、2 行目は毎桁の 1 の位。 */
export function columnRuler(): [tens: string, ones: string] {
  let tens = "";
  let ones = "";
  for (let column = 0; column < DISPLAY_COLUMNS; column++) {
    tens += column % 10 === 0 ? String(column / 10) : " ";
    ones += String(column % 10);
  }
  return [tens, ones];
}
