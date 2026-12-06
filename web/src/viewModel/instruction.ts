// 命令の形（docs/design/basic/simulator.md 2 章）。コアの WebTools を、components/ から使える形で見せる。React に依存しない。

import { WebTools } from "#/core/index";

/** 第 1 ワードから命令の長さを返す。1 か 2、不正命令なら 0。 */
export function instructionLength(first: number): 0 | 1 | 2 {
  return WebTools.instructionLength(first & 0xffff);
}

/**
 * PR の命令の強調にかけるワードの数（docs/design/basic/frontend.md 2.3 節、2.5 節）。
 * 第 1 ワードから決めた命令の長さ。不正命令（長さ 0）なら PR の 1 ワードだけにかけるので 1。
 */
export function instructionWords(first: number): 1 | 2 {
  return instructionLength(first) === 2 ? 2 : 1;
}

/** 命令ワード（1 つか 2 つ）を逆アセンブルする（`LAD GR1,#0041` など。docs/design/basic/simulator.md 2 章）。 */
export function disassemble(iw: readonly number[]): string {
  return WebTools.disassemble((iw[0] ?? 0) & 0xffff, (iw[1] ?? 0) & 0xffff);
}
