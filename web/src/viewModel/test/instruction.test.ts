// PR の命令の強調にかけるワードの数（web/src/viewModel/instruction.ts の instructionWords、docs/design/basic/frontend.md 2.3 節）。
// 命令の長さ（1 か 2）の分。不正命令（長さ 0）なら PR の 1 ワードだけなので 1。
import { describe, expect, it } from "vitest";
import { instructionWords } from "#/viewModel/instruction";

describe("instructionWords", () => {
  it("1 ワードの命令は 1", () => {
    // NOP、LD GR1,GR2、ADDA GR1,GR2、RET
    for (const first of [0x0000, 0x1412, 0x2412, 0x8100]) {
      expect(instructionWords(first)).toBe(1);
    }
  });

  it("2 ワードの命令は 2", () => {
    // LD GR1,adr、ST GR1,adr、LAD GR1,adr、JUMP adr、CALL adr、SVC adr
    for (const first of [0x1012, 0x1112, 0x1212, 0x6402, 0x8002, 0xf000]) {
      expect(instructionWords(first)).toBe(2);
    }
  });

  it("不正命令は 1（PR の 1 ワードだけ）", () => {
    // 未定義の OP と、GR の番号が 8 以上のもの
    for (const first of [0x0100, 0x1300, 0xb000, 0xffff, 0x1080, 0x1489]) {
      expect(instructionWords(first)).toBe(1);
    }
  });
});
