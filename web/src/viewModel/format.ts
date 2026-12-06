// 値の表示の形（docs/design/detail/frontend.md 2.2 節）。React に依存しない。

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

/**
 * 1 ワードの下位 8 ビットを JIS X 0201 の 1 文字にする（docs/design/basic/frontend.md 2.3 節、2.7 節）。上位 8 ビットは無視する。
 * 表示できない符号（制御文字、0x7F〜0xA0、0xE0〜0xFF）は notGraphic（メモリのダンプは "."、ディスプレイは空白）。
 * 0x5C は「¥」、0x7E は「‾」、0xA1〜0xDF は半角カナ。
 */
export function jisX0201Char(value: number, notGraphic = "."): string {
  const code = value & 0xff;
  if (code === 0x5c) {
    return "¥";
  }
  if (code === 0x7e) {
    return "‾";
  }
  if (code >= 0x20 && code <= 0x7d) {
    return String.fromCharCode(code);
  }
  if (code >= 0xa1 && code <= 0xdf) {
    return String.fromCharCode(0xff61 + (code - 0xa1));
  }
  return notGraphic;
}
