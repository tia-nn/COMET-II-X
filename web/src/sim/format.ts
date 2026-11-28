// 値の表示の形（docs/design/frontend.md 4.2 節）。React に依存しない。

/** 16 進数の大文字で、digits 桁に 0 で詰める。 */
export function hex(value: number, digits: number): string {
  return value.toString(16).toUpperCase().padStart(digits, "0");
}

/** 1 ワードを 16 進 4 桁にする。 */
export function hexWord(value: number): string {
  return hex(value & 0xffff, 4);
}

/** 1 ワードを符号付き（2 の補数）の 10 進数にする。 */
export function signedDecimal(value: number): string {
  const word = value & 0xffff;
  return String(word >= 0x8000 ? word - 0x10000 : word);
}
