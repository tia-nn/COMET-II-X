// メモリのダンプのワードの強調（docs/design/basic/frontend.md 2.3 節）。React に依存しない。
// 強調の見た目の重なり方（どれが勝つか）は、ここでは決めない（components/memory/MemoryWord.tsx）。

import { inRange } from "#/viewModel/address";

/** ベクタ表のワードの数（ベクタ 0〜15。CPU 仕様 2.4 節）。 */
export const VECTOR_WORDS = 16;

/** 強調のもとになる、今の状態。 */
export type MemoryMarkSource = {
  pr: number;
  /** PR の命令の強調にかけるワードの数（instructionWords）。 */
  prWords: number;
  sp: number;
  vtb: number;
  /** 「PR へ」「SP へ」で追っているレジスタ。追っていなければ undefined。 */
  focused: "PR" | "SP" | undefined;
  /** 直前の書き込みの番地（latestWrites）。 */
  written: ReadonlySet<number>;
};

/** 1 ワードの強調。 */
export type MemoryMarks = {
  /** そのワードを指すレジスタの名前（"PR"、"PR SP"、"VTB" など）。なければ undefined。 */
  label: string | undefined;
  /** PR の命令か、SP の番地。 */
  register: boolean;
  /** 追っているレジスタの、PR の命令か SP の番地。 */
  focused: boolean;
  /** 直前の書き込み。 */
  written: boolean;
  /** ベクタ表（VTB から 16 ワード）のワード。 */
  vector: boolean;
};

/**
 * 番地のワードの強調。PR の命令は PR から prWords ワード（16 ビットで回り込む）。
 * 名前は、そのレジスタが指す番地（PR は命令の 1 ワード目、VTB はベクタ表の先頭）にだけ、PR、SP、VTB の順に載せる。
 */
export function memoryMarks(address: number, source: MemoryMarkSource): MemoryMarks {
  const isPR = inRange(address, source.pr, source.prWords);
  const isSP = address === source.sp;
  const names = [address === source.pr && "PR", isSP && "SP", address === source.vtb && "VTB"].filter((name) => name !== false);
  return {
    label: names.length > 0 ? names.join(" ") : undefined,
    register: isPR || isSP,
    focused: (source.focused === "PR" && isPR) || (source.focused === "SP" && isSP),
    written: source.written.has(address),
    vector: inRange(address, source.vtb, VECTOR_WORDS),
  };
}
