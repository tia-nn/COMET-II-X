// 命令の形（docs/design/simulator.md 2.1 節）。コアの WebTools を、components/ から使える形で見せる。React に依存しない。

import { WebTools } from "../core";

/** 第 1 ワードから命令の長さを返す。1 か 2、不正命令なら 0。 */
export function instructionLength(first: number): 0 | 1 | 2 {
  return WebTools.instructionLength(first & 0xffff);
}
