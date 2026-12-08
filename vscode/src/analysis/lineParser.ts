// CASL II/X の 1 行構文解析とカーソル位置判定（基本設計 4〜7 章）。

import { NO_OPERAND_OPS } from "#/data/reference";

export interface TextSpan {
  readonly text: string;
  /** 0 始まりの UTF-16 開始位置。 */
  readonly start: number;
  /** 0 始まりの UTF-16 終了位置（排他的）。 */
  readonly end: number;
}

export interface StringRange {
  /** 開始の `'` の UTF-16 位置。 */
  readonly start: number;
  /** 終了の `'` の次の UTF-16 位置（閉じていない場合は行末）。 */
  readonly end: number;
  readonly closed: boolean;
}

export interface ParsedOperand {
  /** 0 始まりのオペランド番号。 */
  readonly index: number;
  readonly raw: string;
  /** 0 始まりの UTF-16 開始位置。 */
  readonly start: number;
  /** 0 始まりの UTF-16 終了位置（排他的）。 */
  readonly end: number;
  /** 先頭が `=` のリテラルか。 */
  readonly isLiteral: boolean;
  /** `=` を除いた値の開始位置（リテラルでなければ start と同じ）。 */
  readonly valueStart: number;
  readonly valueText: string;
}

export interface ParsedLine {
  /** 0 始まりの行番号。 */
  readonly line: number;
  /** 末尾の CR を除いた行文字列。 */
  readonly rawText: string;
  readonly label?: TextSpan;
  readonly opcode?: TextSpan;
  /** 命令コードの後ろ（空白後）にオペランド領域が始まる位置。存在する場合のみ。 */
  readonly operandAreaStart?: number;
  /** オペランド文字列全体の終端位置（オペランドが存在する場合のみ）。 */
  readonly operandAreaEnd?: number;
  readonly operands: readonly ParsedOperand[];
  /** 行内の文字定数 `'...'` の範囲一覧。 */
  readonly stringRanges: readonly StringRange[];
  /** 注釈の開始位置（`;` または暗黙の注釈の開始位置）。存在しない場合は undefined。 */
  readonly commentStart?: number;
  /** `;` による明示的な注釈か（false の場合は暗黙の注釈）。 */
  readonly isExplicitComment: boolean;
}

export type CursorSection = "comment" | "string" | "label" | "before-opcode" | "opcode" | "operand" | "empty";

export interface CursorContext {
  readonly section: CursorSection;
  readonly operand?: ParsedOperand;
}

/** 改行コード（CRLF / LF）でテキストを行配列へ分割する（末尾の CR を除去）。 */
export function splitLines(text: string): string[] {
  return text.split(/\r?\n/);
}

function isSpace(ch: string): boolean {
  return ch === " " || ch === "\t";
}

/**
 * アセンブラの列（Unicode 符号位置の 1 始まり）を UTF-16 の位置（0 始まり）へ変換する。
 * web/src/editor/sourceMarks.ts の columnToOffset と同一規則。
 */
export function columnToOffset(lineText: string, column: number): number {
  let offset = 0;
  for (let c = 1; c < column && offset < lineText.length; c++) {
    const code = lineText.codePointAt(offset) ?? 0;
    offset += code > 0xffff ? 2 : 1;
  }
  return offset;
}

/**
 * from（UTF-16 の位置）から始まる項の終わり（UTF-16 の位置、排他的）を返す。
 * 引用（'...'）の外で次に現れる空白、`,`、`;`、行末のいずれかまで。
 */
export function termEnd(lineText: string, from: number): number {
  let quoted = false;
  let i = from;
  for (; i < lineText.length; i++) {
    const ch = lineText[i];
    if (ch === "'") {
      quoted = !quoted;
    } else if (!quoted && (isSpace(ch) || ch === "," || ch === ";")) {
      break;
    }
  }
  return i;
}

/** 1 行を字句解析し、ラベル・命令コード・オペランド・注釈・文字定数範囲を取り出す。 */
export function parseLine(line: number, rawText: string): ParsedLine {
  const len = rawText.length;
  let i = 0;

  // 空白のみの行、または行頭空白 + `;` の注釈行
  while (i < len && isSpace(rawText[i])) {
    i++;
  }
  if (i === len) {
    return { line, rawText, operands: [], stringRanges: [], isExplicitComment: false };
  }
  if (rawText[i] === ";") {
    return {
      line,
      rawText,
      operands: [],
      stringRanges: [],
      commentStart: i,
      isExplicitComment: true,
    };
  }

  let label: TextSpan | undefined;
  // 1 文字目が空白でも `;` でもない場合はラベル欄
  if (i === 0) {
    const labelStart = 0;
    while (i < len && !isSpace(rawText[i]) && rawText[i] !== ";") {
      i++;
    }
    label = { text: rawText.slice(labelStart, i), start: labelStart, end: i };
  }

  // ラベル直後の空白をスキップ
  while (i < len && isSpace(rawText[i])) {
    i++;
  }
  if (i >= len) {
    return { line, rawText, label, operands: [], stringRanges: [], isExplicitComment: false };
  }
  if (rawText[i] === ";") {
    return {
      line,
      rawText,
      label,
      operands: [],
      stringRanges: [],
      commentStart: i,
      isExplicitComment: true,
    };
  }

  // 命令コード欄
  const opStart = i;
  while (i < len && !isSpace(rawText[i]) && rawText[i] !== ";") {
    i++;
  }
  const opcode: TextSpan = { text: rawText.slice(opStart, i), start: opStart, end: i };

  // 命令コード直後の空白をスキップ
  while (i < len && isSpace(rawText[i])) {
    i++;
  }
  if (i >= len) {
    return {
      line,
      rawText,
      label,
      opcode,
      operandAreaStart: opcode.end < len ? len : undefined,
      operands: [],
      stringRanges: [],
      isExplicitComment: false,
    };
  }
  if (rawText[i] === ";") {
    return {
      line,
      rawText,
      label,
      opcode,
      operandAreaStart: i,
      operands: [],
      stringRanges: [],
      commentStart: i,
      isExplicitComment: true,
    };
  }

  // オペランドを取らない命令（NOP, RET, END 等）は `;` 以降のみコメントとして扱う
  if (NO_OPERAND_OPS.has(opcode.text)) {
    const semiIdx = rawText.indexOf(";", i);
    const commentStart = semiIdx >= 0 ? semiIdx : undefined;
    return {
      line,
      rawText,
      label,
      opcode,
      operandAreaStart: i,
      operands: [],
      stringRanges: [],
      commentStart,
      isExplicitComment: commentStart !== undefined,
    };
  }

  // オペランド領域（引用符 `'...'` 内の空白・`,`・`;` を考慮して終端まで読む）
  const operandAreaStart = i;
  const stringRanges: StringRange[] = [];
  let inQuote = false;
  let quoteStart = -1;

  while (i < len) {
    const ch = rawText[i];
    if (inQuote) {
      if (ch === "'") {
        if (i + 1 < len && rawText[i + 1] === "'") {
          // エスケープされた `''`
          i += 2;
          continue;
        }
        stringRanges.push({ start: quoteStart, end: i + 1, closed: true });
        inQuote = false;
        quoteStart = -1;
      }
      i++;
    } else {
      if (ch === "'") {
        inQuote = true;
        quoteStart = i;
        i++;
      } else if (isSpace(ch) || ch === ";") {
        break;
      } else {
        i++;
      }
    }
  }

  if (inQuote && quoteStart >= 0) {
    stringRanges.push({ start: quoteStart, end: i, closed: false });
  }

  const operandAreaEnd = i;
  const operands = splitOperands(rawText, operandAreaStart, operandAreaEnd);

  // オペランド後ろの空白または `;` 以降はすべて注釈（`;` がなければ暗黙の注釈）
  let commentStart: number | undefined;
  let isExplicitComment = false;
  if (i < len) {
    if (rawText[i] === ";") {
      commentStart = i;
      isExplicitComment = true;
    } else if (isSpace(rawText[i])) {
      commentStart = i;
      let j = i;
      while (j < len && isSpace(rawText[j])) {
        j++;
      }
      if (j < len && rawText[j] === ";") {
        isExplicitComment = true;
      }
    }
  }

  return {
    line,
    rawText,
    label,
    opcode,
    operandAreaStart,
    operandAreaEnd,
    operands,
    stringRanges,
    commentStart,
    isExplicitComment,
  };
}

/** オペランド領域を引用外の `,` で分割する（末尾が `,` の場合は空の最終オペランドも含める）。 */
function splitOperands(rawText: string, areaStart: number, areaEnd: number): ParsedOperand[] {
  const result: ParsedOperand[] = [];
  let itemStart = areaStart;
  let inQuote = false;
  let index = 0;

  const pushItem = (start: number, end: number): void => {
    const raw = rawText.slice(start, end);
    const isLiteral = raw.startsWith("=");
    const valueStart = isLiteral ? start + 1 : start;
    const valueText = isLiteral ? raw.slice(1) : raw;
    result.push({
      index,
      raw,
      start,
      end,
      isLiteral,
      valueStart,
      valueText,
    });
    index++;
  };

  for (let i = areaStart; i < areaEnd; i++) {
    const ch = rawText[i];
    if (inQuote) {
      if (ch === "'") {
        if (i + 1 < areaEnd && rawText[i + 1] === "'") {
          i++;
          continue;
        }
        inQuote = false;
      }
    } else if (ch === "'") {
      inQuote = true;
    } else if (ch === ",") {
      pushItem(itemStart, i);
      itemStart = i + 1;
    }
  }

  pushItem(itemStart, areaEnd);
  return result;
}

/** 指定の UTF-16 位置が注釈（`;` または暗黙の注釈）内にあるか。 */
export function isInsideComment(parsed: ParsedLine, character: number): boolean {
  return parsed.commentStart !== undefined && character >= parsed.commentStart;
}

/** 指定の UTF-16 位置が文字定数 `'...'` の内側（開始 `'` の直後から終了 `'` まで）にあるか。 */
export function isInsideString(parsed: ParsedLine, character: number): boolean {
  for (const r of parsed.stringRanges) {
    // 開始の `'` そのものの位置は文字定数開始直前ではなく中/端として扱うが、
    // 閉じた `'` の直後（r.end）は文字定数の外とする。
    if (r.closed) {
      if (character > r.start && character < r.end) {
        return true;
      }
    } else if (character > r.start && character <= r.end) {
      return true;
    }
  }
  return false;
}

/** カーソル位置のトークン種別と位置するオペランドを特定する。 */
export function getCursorContext(parsed: ParsedLine, character: number): CursorContext {
  if (isInsideComment(parsed, character)) {
    return { section: "comment" };
  }
  if (isInsideString(parsed, character)) {
    return { section: "string" };
  }

  if (parsed.label && character <= parsed.label.end) {
    return { section: "label" };
  }

  // 行頭（1 文字目）が空白で始まらない空行では、位置 0 はラベル入力位置
  if (!parsed.label && !parsed.opcode) {
    return character === 0 ? { section: "label" } : { section: "opcode" };
  }

  if (parsed.label && !parsed.opcode) {
    // ラベルの後ろに空白があるなら命令コード位置
    return character > parsed.label.end ? { section: "opcode" } : { section: "label" };
  }

  if (parsed.opcode) {
    if (character < parsed.opcode.start) {
      return { section: "before-opcode" };
    }
    if (character <= parsed.opcode.end) {
      return { section: "opcode" };
    }
  }

  // オペランドを取らない命令の後ろで `;` 以外のテキストがある場合はオペランド域扱い（ただし補完等で個別に制御）
  if (parsed.operands.length === 0) {
    if (parsed.opcode && NO_OPERAND_OPS.has(parsed.opcode.text)) {
      return { section: "empty" };
    }
    return { section: "operand" };
  }

  for (const op of parsed.operands) {
    if (character >= op.start && character <= op.end) {
      return { section: "operand", operand: op };
    }
  }

  // 命令コードと最初のオペランドの間の空白上（またはオペランド領域内の先頭）
  if (parsed.opcode && character > parsed.opcode.end) {
    return { section: "operand", operand: parsed.operands[0] };
  }

  return { section: "empty" };
}
