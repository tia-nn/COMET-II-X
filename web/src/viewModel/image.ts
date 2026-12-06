// $readmemh のイメージの行（docs/design/basic/simulator.md 2 章、docs/design/basic/frontend.md 2.5 節）。React に依存しない。

import { WebTools } from "#/core/index";

/** イメージの 1 行の種類。 */
export type ImageLineKind = "word" | "directive" | "comment" | "blank";

/** イメージの 1 行を、表示のために分けたもの。 */
export type ImageLineParts = {
  kind: ImageLineKind;
  /** 行の先頭の値（ワードの 16 進、`@` の番地）。コメントの行と空の行では ""。前の空白も含む。 */
  code: string;
  /** code の後ろ（空白とコメント）。コメントの行では行の全体。 */
  rest: string;
};

/** イメージの文字列を行に分ける。最後の改行の後の空の行は数えない。 */
export function imageLines(text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

/** 1 行を、先頭の値とその後ろに分ける。 */
export function splitImageLine(line: string): ImageLineParts {
  const match = /^(\s*)(\S*)([\s\S]*)$/.exec(line);
  const lead = match?.[1] ?? "";
  const token = match?.[2] ?? "";
  const rest = match?.[3] ?? "";
  if (token === "") {
    return { kind: "blank", code: "", rest: line };
  }
  if (token.startsWith("//")) {
    return { kind: "comment", code: "", rest: line };
  }
  return { kind: token.startsWith("@") ? "directive" : "word", code: lead + token, rest };
}

/**
 * 行ごとの番地。ワードの行はその番地、`@` の行、コメントの行、空の行は -1。
 * 形式の誤りで解析できなければ、すべて -1 にする（開けたイメージだけを渡すので、ふつうは起きない）。
 */
export function imageLineAddresses(text: string): number[] {
  try {
    return WebTools.imageLineAddresses(text);
  } catch {
    return [];
  }
}

/** ワードの行の値（先頭の 16 進）。ワードの行でなければ undefined。 */
export function imageWordValue(line: string): number | undefined {
  const parts = splitImageLine(line);
  if (parts.kind !== "word") {
    return undefined;
  }
  const value = parseInt(parts.code.trim(), 16);
  return Number.isNaN(value) ? undefined : value & 0xffff;
}

/** 番地ごとに、その番地を書く最後の行の番号（0 から）。`@` で戻って同じ番地を書くと、後の行がメモリに残る。 */
export function lastLineOfAddress(addresses: readonly number[]): Map<number, number> {
  const last = new Map<number, number>();
  addresses.forEach((address, i) => {
    if (address >= 0) {
      last.set(address, i);
    }
  });
  return last;
}
