// 1 ファイルの軽量構文解析モデル（プログラム・マクロ・ラベル・参照の抽出）。

import { type ParsedLine, type ParsedOperand, parseLine, splitLines } from "#/analysis/lineParser";
import { CONTROL_REG_OPS, CONTROL_REGISTER_MAP, DIRECTIVE_MAP, INSTRUCTION_MAP, isGeneralRegisterName, STANDARD_MACRO_MAP } from "#/data/reference";

export type LabelSymbolKind = "entry" | "data" | "storage" | "code";

export interface LabelDefinition {
  readonly name: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly kind: LabelSymbolKind;
  readonly program: string;
  /** プログラム内のどの定義か（ホバー・アウトライン補足用）。 */
  readonly opcode?: string;
}

export interface LabelReference {
  readonly name: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly program: string;
  readonly context: "operand" | "start" | "global" | "macro-arg";
}

export interface GlobalDeclaration {
  readonly name: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
}

export interface MacroCallSite {
  readonly name: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly program: string;
}

export interface ProgramBlock {
  readonly name: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly closed: boolean;
  readonly entrySpan: { readonly line: number; readonly start: number; readonly end: number };
  readonly startOperand?: { readonly name: string; readonly line: number; readonly start: number; readonly end: number };
  readonly labels: readonly LabelDefinition[];
  readonly labelMap: ReadonlyMap<string, LabelDefinition>;
  readonly globals: readonly GlobalDeclaration[];
  readonly globalSet: ReadonlySet<string>;
  readonly references: readonly LabelReference[];
  readonly macroCalls: readonly MacroCallSite[];
}

export interface MacroParamDef {
  readonly name: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
}

export interface MacroParamRef {
  readonly name: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
}

export interface MacroBlock {
  readonly name: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly closed: boolean;
  readonly nameSpan: { readonly line: number; readonly start: number; readonly end: number };
  readonly params: readonly MacroParamDef[];
  readonly paramMap: ReadonlyMap<string, MacroParamDef>;
  readonly paramRefs: readonly MacroParamRef[];
  readonly bodyLines: readonly string[];
}

export type BlockAtLine =
  | { readonly kind: "program"; readonly block: ProgramBlock }
  | { readonly kind: "macro"; readonly block: MacroBlock }
  | { readonly kind: "outside" };

export interface DocumentModel {
  readonly file: string;
  readonly lines: readonly ParsedLine[];
  readonly programs: readonly ProgramBlock[];
  readonly macros: readonly MacroBlock[];
  readonly lineBlocks: readonly BlockAtLine[];
}

const LABEL_PATTERN = /^[A-Z][A-Z0-9]*$/;
const MACRO_PARAM_PATTERN = /^&[A-Z][A-Z0-9]*$/;
const DECIMAL_PATTERN = /^[+-]?[0-9]+$/;
const HEX_PATTERN = /^#[0-9A-Fa-f]+$/;

/** ラベル名（英大文字始まり、英大文字と数字、GR0〜GR7 以外）として扱う語か。 */
export function isLabelIdentifier(token: string): boolean {
  return LABEL_PATTERN.test(token) && !isGeneralRegisterName(token);
}

/** 10 進定数・16 進定数・文字定数か。 */
export function isNumericOrCharConstant(token: string): boolean {
  return DECIMAL_PATTERN.test(token) || HEX_PATTERN.test(token) || token.startsWith("'");
}

/** ファイル全体のテキストを構文解析し、プログラム・マクロ・ラベル・参照を抽出する。 */
export function parseDocument(file: string, text: string): DocumentModel {
  const rawLines = splitLines(text);
  const parsedLines = rawLines.map((raw, idx) => parseLine(idx, raw));

  const programs: ProgramBlock[] = [];
  const macros: MacroBlock[] = [];
  const lineBlocks: BlockAtLine[] = new Array<BlockAtLine>(parsedLines.length).fill({ kind: "outside" });

  // ビルド用の可変状態
  interface MutableProgram {
    name: string;
    startLine: number;
    endLine: number;
    closed: boolean;
    entrySpan: { line: number; start: number; end: number };
    startOperand?: { name: string; line: number; start: number; end: number };
    labels: LabelDefinition[];
    labelMap: Map<string, LabelDefinition>;
    globals: GlobalDeclaration[];
    globalSet: Set<string>;
    references: LabelReference[];
    macroCalls: MacroCallSite[];
  }

  interface MutableMacro {
    name: string;
    startLine: number;
    endLine: number;
    closed: boolean;
    nameSpan: { line: number; start: number; readonly end: number };
    params: MacroParamDef[];
    paramMap: Map<string, MacroParamDef>;
    paramRefs: MacroParamRef[];
    bodyLines: string[];
  }

  let currentProgram: MutableProgram | undefined;
  let currentMacro: MutableMacro | undefined;
  const definedMacros = new Map<string, MacroBlock>();

  const finalizeProgram = (endLine: number, closed: boolean): void => {
    if (!currentProgram) return;
    currentProgram.endLine = endLine;
    currentProgram.closed = closed;
    const finalized: ProgramBlock = currentProgram;
    programs.push(finalized);
    for (let l = finalized.startLine; l <= finalized.endLine; l++) {
      lineBlocks[l] = { kind: "program", block: finalized };
    }
    currentProgram = undefined;
  };

  const finalizeMacro = (endLine: number, closed: boolean): void => {
    if (!currentMacro) return;
    currentMacro.endLine = endLine;
    currentMacro.closed = closed;
    const finalized: MacroBlock = currentMacro;
    macros.push(finalized);
    definedMacros.set(finalized.name, finalized);
    for (let l = finalized.startLine; l <= finalized.endLine; l++) {
      lineBlocks[l] = { kind: "macro", block: finalized };
    }
    currentMacro = undefined;
  };

  for (const pl of parsedLines) {
    const opText = pl.opcode?.text;

    // ブロック開始・終了の判定
    if (opText === "START" && pl.label) {
      if (currentProgram) finalizeProgram(pl.line - 1, false);
      if (currentMacro) finalizeMacro(pl.line - 1, false);

      const entryName = pl.label.text;
      const entryDef: LabelDefinition = {
        name: entryName,
        line: pl.line,
        start: pl.label.start,
        end: pl.label.end,
        kind: "entry",
        program: entryName,
        opcode: "START",
      };
      const labelMap = new Map<string, LabelDefinition>([[entryName, entryDef]]);
      const references: LabelReference[] = [];
      let startOperand: MutableProgram["startOperand"];

      if (pl.operands.length >= 1 && isLabelIdentifier(pl.operands[0].raw)) {
        const op0 = pl.operands[0];
        startOperand = { name: op0.raw, line: pl.line, start: op0.start, end: op0.end };
        references.push({
          name: op0.raw,
          line: pl.line,
          start: op0.start,
          end: op0.end,
          program: entryName,
          context: "start",
        });
      }

      currentProgram = {
        name: entryName,
        startLine: pl.line,
        endLine: pl.line,
        closed: false,
        entrySpan: { line: pl.line, start: pl.label.start, end: pl.label.end },
        startOperand,
        labels: [entryDef],
        labelMap,
        globals: [],
        globalSet: new Set<string>(),
        references,
        macroCalls: [],
      };
      continue;
    }

    if (opText === "MACRO" && pl.label && !currentProgram) {
      if (currentMacro) finalizeMacro(pl.line - 1, false);

      const macroName = pl.label.text;
      const params: MacroParamDef[] = [];
      const paramMap = new Map<string, MacroParamDef>();
      for (const op of pl.operands) {
        if (MACRO_PARAM_PATTERN.test(op.raw)) {
          const def: MacroParamDef = { name: op.raw, line: pl.line, start: op.start, end: op.end };
          params.push(def);
          if (!paramMap.has(op.raw)) {
            paramMap.set(op.raw, def);
          }
        }
      }

      currentMacro = {
        name: macroName,
        startLine: pl.line,
        endLine: pl.line,
        closed: false,
        nameSpan: { line: pl.line, start: pl.label.start, end: pl.label.end },
        params,
        paramMap,
        paramRefs: [],
        bodyLines: [],
      };
      continue;
    }

    if (opText === "END") {
      if (currentProgram) {
        finalizeProgram(pl.line, true);
        continue;
      }
      if (currentMacro) {
        finalizeMacro(pl.line, true);
        continue;
      }
    }

    // ブロック内部の解析
    if (currentProgram) {
      if (pl.label && isLabelIdentifier(pl.label.text) && opText !== "GLOBAL" && opText !== "END") {
        const kind: LabelSymbolKind = opText === "DC" ? "data" : opText === "DS" || opText === "ORG" ? "storage" : "code";
        const def: LabelDefinition = {
          name: pl.label.text,
          line: pl.line,
          start: pl.label.start,
          end: pl.label.end,
          kind,
          program: currentProgram.name,
          opcode: opText,
        };
        currentProgram.labels.push(def);
        if (!currentProgram.labelMap.has(def.name)) {
          currentProgram.labelMap.set(def.name, def);
        }
      }

      if (opText === "GLOBAL") {
        for (const op of pl.operands) {
          if (isLabelIdentifier(op.raw)) {
            currentProgram.globals.push({ name: op.raw, line: pl.line, start: op.start, end: op.end });
            currentProgram.globalSet.add(op.raw);
            currentProgram.references.push({
              name: op.raw,
              line: pl.line,
              start: op.start,
              end: op.end,
              program: currentProgram.name,
              context: "global",
            });
          }
        }
      } else if (opText === "DC") {
        for (const op of pl.operands) {
          if (isLabelIdentifier(op.raw)) {
            currentProgram.references.push({
              name: op.raw,
              line: pl.line,
              start: op.start,
              end: op.end,
              program: currentProgram.name,
              context: "operand",
            });
          }
        }
      } else if (opText !== undefined) {
        const isKnownBuiltin = INSTRUCTION_MAP.has(opText) || DIRECTIVE_MAP.has(opText) || STANDARD_MACRO_MAP.has(opText);
        const isUserMacro = !isKnownBuiltin && definedMacros.has(opText);
        if (isUserMacro && pl.opcode) {
          currentProgram.macroCalls.push({
            name: opText,
            line: pl.line,
            start: pl.opcode.start,
            end: pl.opcode.end,
            program: currentProgram.name,
          });
        }
        if (INSTRUCTION_MAP.has(opText) || isUserMacro) {
          collectInstructionOperandRefs(pl, opText, currentProgram.name, isUserMacro ? "macro-arg" : "operand", currentProgram.references);
        }
      }
      continue;
    }

    if (currentMacro) {
      currentMacro.bodyLines.push(pl.rawText);
      for (const op of pl.operands) {
        // マクロ本体内の仮引数参照（`&NAME` または `=&NAME` 等）
        if (!op.isLiteral && MACRO_PARAM_PATTERN.test(op.raw)) {
          currentMacro.paramRefs.push({
            name: op.raw,
            line: pl.line,
            start: op.start,
            end: op.end,
          });
        }
      }
    }
  }

  // ファイル末尾で未閉じのブロックがあれば閉じる
  const lastLine = Math.max(0, parsedLines.length - 1);
  if (currentProgram) finalizeProgram(lastLine, false);
  if (currentMacro) finalizeMacro(lastLine, false);

  return {
    file,
    lines: parsedLines,
    programs,
    macros,
    lineBlocks,
  };
}

function collectInstructionOperandRefs(pl: ParsedLine, opText: string, program: string, context: "operand" | "macro-arg", out: LabelReference[]): void {
  for (const op of pl.operands) {
    if (shouldSkipControlReg(opText, op)) continue;
    if (!op.isLiteral && isLabelIdentifier(op.raw)) {
      out.push({
        name: op.raw,
        line: pl.line,
        start: op.start,
        end: op.end,
        program,
        context,
      });
    }
  }
}

function shouldSkipControlReg(opText: string, op: ParsedOperand): boolean {
  return CONTROL_REG_OPS.has(opText) && op.index === 1 && CONTROL_REGISTER_MAP.has(op.raw);
}
