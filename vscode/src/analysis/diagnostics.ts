// Casl2xError からエディタ診断情報への変換（基本設計 5.2・5.3 節）。

import { columnToOffset, splitLines, termEnd } from "#/analysis/lineParser";
import type { Casl2xError } from "#/core/index";

export interface DiagnosticItem {
  /** 対象ファイル名（空文字列の場合は project.json 宛て）。 */
  readonly file: string;
  /** 0 始まりの行番号。 */
  readonly line: number;
  /** 0 始まりの UTF-16 開始列。 */
  readonly startCol: number;
  /** 0 始まりの UTF-16 終了列。 */
  readonly endCol: number;
  readonly message: string;
  readonly severity: "error";
  readonly source: "casl2x";
}

/**
 * 1 つの Casl2xError を DiagnosticItem へ変換する。
 * fileTexts から対象ファイルの行テキストを取得して UTF-16 位置・項の範囲を求める。
 */
export function convertCasl2xError(error: Casl2xError, getFileText: (fileName: string) => string | undefined): DiagnosticItem {
  const message = error.stage === "link" ? `[リンク] ${error.message}` : error.message;

  if (error.line <= 0) {
    return {
      file: error.file,
      line: 0,
      startCol: 0,
      endCol: 0,
      message,
      severity: "error",
      source: "casl2x",
    };
  }

  const lineIndex = error.line - 1;
  const text = getFileText(error.file);
  const lineText = text !== undefined ? (splitLines(text)[lineIndex] ?? "") : "";

  if (error.column >= 1) {
    const startCol = columnToOffset(lineText, error.column);
    let endCol = termEnd(lineText, startCol);
    if (endCol <= startCol && startCol < lineText.length) {
      const code = lineText.codePointAt(startCol) ?? 0;
      endCol = startCol + (code > 0xffff ? 2 : 1);
    }
    return {
      file: error.file,
      line: lineIndex,
      startCol,
      endCol,
      message,
      severity: "error",
      source: "casl2x",
    };
  }

  // column === 0: 対象行の最初の非空白文字から末尾空白を除く行末まで
  let startCol = 0;
  while (startCol < lineText.length && (lineText[startCol] === " " || lineText[startCol] === "\t")) {
    startCol++;
  }
  let endCol = lineText.length;
  while (endCol > startCol && (lineText[endCol - 1] === " " || lineText[endCol - 1] === "\t")) {
    endCol--;
  }

  return {
    file: error.file,
    line: lineIndex,
    startCol,
    endCol,
    message,
    severity: "error",
    source: "casl2x",
  };
}

/** エラー配列をファイル名ごとの DiagnosticItem 配列へ変換する。 */
export function convertCasl2xErrors(errors: readonly Casl2xError[], getFileText: (fileName: string) => string | undefined): DiagnosticItem[] {
  return errors.map((err) => convertCasl2xError(err, getFileText));
}
