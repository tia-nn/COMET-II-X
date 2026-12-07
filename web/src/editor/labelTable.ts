// ラベルの表の行（docs/design/basic/frontend.md 3.6 節）。React を知らない関数にして、Node.js でテストする。

import type { Casl2xLabel, Casl2xProgram } from "#/core/index";
import { hexWord } from "#/viewModel/format";

/** 最初のプログラムの入口名の補足。 */
export const ENTRY_NOTE = "入口名。実行開始";
/** ほかのプログラムの入口名の補足。 */
export const OTHER_ENTRY_NOTE = "入口名";
/** GLOBAL で公開したラベルの補足。 */
export const GLOBAL_NOTE = "公開";

/** 表の 1 行。 */
export type LabelRow = {
  name: string;
  /** 番地（4 桁の 16 進）。 */
  address: string;
  /** 定義したファイルのパス。 */
  file: string;
  /** 定義した行（1 から）。 */
  line: number;
  /** 補足。入口名と公開したラベルだけ。ほかは ""。 */
  note: string;
};

/** プログラムごとのまとまり。 */
export type LabelGroup = {
  /** 入口名。 */
  program: string;
  /** プログラムを定義したファイルのパス。 */
  file: string;
  rows: LabelRow[];
};

/**
 * ラベルを、プログラムごとにまとめて表の行にする。
 * プログラムは programs の並び（リンクの順）、その中のラベルは番地の順（同じ番地なら入口名を先）。
 */
export function labelGroups(programs: readonly Casl2xProgram[], labels: readonly Casl2xLabel[]): LabelGroup[] {
  return programs.map((p, i) => {
    const own = labels
      .filter((l) => l.program === p.name)
      .map((l, order) => ({ l, order }))
      .sort((a, b) => a.l.address - b.l.address || entryFirst(a.l) - entryFirst(b.l) || a.order - b.order)
      .map(({ l }) => l);
    return {
      program: p.name,
      file: p.file,
      rows: own.map((l) => ({
        name: l.name,
        address: hexWord(l.address),
        file: l.file,
        line: l.line,
        note: noteOf(l, i === 0),
      })),
    };
  });
}

function entryFirst(l: Casl2xLabel): number {
  return l.kind === "entry" ? 0 : 1;
}

function noteOf(l: Casl2xLabel, firstProgram: boolean): string {
  switch (l.kind) {
    case "entry":
      return firstProgram ? ENTRY_NOTE : OTHER_ENTRY_NOTE;
    case "global":
      return GLOBAL_NOTE;
    case "local":
      return "";
  }
}
