// ナビゲーション（定義へ移動・参照の検索）、アウトライン、折りたたみ範囲（基本設計 3 章・8 章）。

import { isLabelIdentifier, type ProgramBlock } from "#/analysis/documentModel";
import { getCursorContext, type ParsedLine, type ParsedOperand } from "#/analysis/lineParser";
import { type AnalysisSnapshot, getScopeFiles, resolveLabelInProgram, resolvePublicLabel, resolveUserMacroBeforeLine } from "#/analysis/workspaceIndex";
import { CONTROL_REG_OPS, CONTROL_REGISTER_MAP, STANDARD_MACRO_MAP } from "#/data/reference";
import type { DocumentSymbolNode, FoldingSpan, Location, Position, Range } from "#/features/types";

const MACRO_PARAM_PATTERN = /^&[A-Z][A-Z0-9]*$/;

function makeRange(line: number, start: number, end: number): Range {
  return {
    start: { line, character: start },
    end: { line, character: end },
  };
}

function formatHex4(value: number): string {
  return `#${(value & 0xffff).toString(16).toUpperCase().padStart(4, "0")}`;
}

function isControlRegOperand(pl: ParsedLine, op: ParsedOperand): boolean {
  return pl.opcode !== undefined && CONTROL_REG_OPS.has(pl.opcode.text) && op.index === 1 && CONTROL_REGISTER_MAP.has(op.raw);
}

/** 定義へ移動（基本設計 8.1 節）。 */
export function getDefinition(snapshot: AnalysisSnapshot, file: string, position: Position): Location | null {
  const doc = snapshot.documents.get(file);
  if (!doc) return null;
  const pl = doc.lines[position.line];
  if (!pl) return null;

  const ctx = getCursorContext(pl, position.character);
  if (ctx.section === "comment" || ctx.section === "string") return null;

  const block = doc.lineBlocks[pl.line] ?? { kind: "outside" };

  // マクロ呼び出しの命令コード位置
  if (ctx.section === "opcode" && pl.opcode) {
    const opText = pl.opcode.text;
    if (STANDARD_MACRO_MAP.has(opText)) return null;
    if (block.kind === "program") {
      const macro = resolveUserMacroBeforeLine(snapshot, file, pl.line, opText);
      if (macro) {
        return {
          file,
          range: makeRange(macro.nameSpan.line, macro.nameSpan.start, macro.nameSpan.end),
        };
      }
    }
    return null;
  }

  if (ctx.section !== "operand" || !ctx.operand) return null;
  const op = ctx.operand;

  // マクロ本体内の `&仮引数`
  if (block.kind === "macro" && MACRO_PARAM_PATTERN.test(op.raw)) {
    const paramDef = block.block.paramMap.get(op.raw);
    if (paramDef) {
      return {
        file,
        range: makeRange(paramDef.line, paramDef.start, paramDef.end),
      };
    }
    return null;
  }

  if (op.isLiteral || isControlRegOperand(pl, op) || !isLabelIdentifier(op.raw)) {
    return null;
  }

  const opText = pl.opcode?.text;
  if (block.kind === "program") {
    if (opText === "START" || opText === "GLOBAL") {
      const localDef = block.block.labelMap.get(op.raw);
      if (!localDef) return null;
      if (opText === "START" && localDef.kind === "entry") return null;
      return {
        file,
        range: makeRange(localDef.line, localDef.start, localDef.end),
      };
    }

    const resolved = resolveLabelInProgram(snapshot, file, block.block.name, op.raw);
    if (resolved) {
      return {
        file: resolved.file,
        range: makeRange(resolved.line, resolved.start, resolved.end),
      };
    }
    return null;
  }

  if (block.kind === "macro") {
    const resolved = resolvePublicLabel(snapshot, file, op.raw);
    if (resolved) {
      return {
        file: resolved.file,
        range: makeRange(resolved.line, resolved.start, resolved.end),
      };
    }
  }

  return null;
}

type LabelTarget = {
  readonly name: string;
  readonly originFile: string;
  readonly originProgram: string;
  readonly isPublic: boolean;
};

function resolveLabelTargetAtPosition(
  snapshot: AnalysisSnapshot,
  file: string,
  pl: ParsedLine,
  section: "label" | "operand",
  operand: ParsedOperand | undefined,
): LabelTarget | undefined {
  const doc = snapshot.documents.get(file);
  if (!doc) return undefined;
  const block = doc.lineBlocks[pl.line] ?? { kind: "outside" };
  if (block.kind !== "program") return undefined;
  const prog = block.block;

  if (section === "label" && pl.label) {
    const def = prog.labelMap.get(pl.label.text);
    if (!def) return undefined;
    const isPublic = def.kind === "entry" || prog.globalSet.has(def.name);
    return { name: def.name, originFile: file, originProgram: prog.name, isPublic };
  }

  if (section === "operand" && operand) {
    if (operand.isLiteral || isControlRegOperand(pl, operand) || !isLabelIdentifier(operand.raw)) {
      return undefined;
    }
    const opText = pl.opcode?.text;
    if (opText === "START" || opText === "GLOBAL") {
      const def = prog.labelMap.get(operand.raw);
      if (!def) return undefined;
      if (opText === "START" && def.kind === "entry") return undefined;
      return {
        name: def.name,
        originFile: file,
        originProgram: prog.name,
        isPublic: def.kind === "entry" || prog.globalSet.has(def.name),
      };
    }

    const resolved = resolveLabelInProgram(snapshot, file, prog.name, operand.raw);
    if (!resolved) return undefined;
    return {
      name: resolved.name,
      originFile: resolved.file,
      originProgram: resolved.program,
      isPublic: resolved.kind === "entry" || resolved.kind === "global",
    };
  }

  return undefined;
}

function collectRefsInProgram(prog: ProgramBlock, file: string, name: string, out: Location[]): void {
  for (const r of prog.references) {
    if (r.name === name) {
      out.push({ file, range: makeRange(r.line, r.start, r.end) });
    }
  }
}

/** 参照の検索（基本設計 8.2 節）。 */
export function getReferences(snapshot: AnalysisSnapshot, file: string, position: Position, includeDeclaration: boolean): Location[] {
  const doc = snapshot.documents.get(file);
  if (!doc) return [];
  const pl = doc.lines[position.line];
  if (!pl) return [];

  const ctx = getCursorContext(pl, position.character);
  if (ctx.section === "comment" || ctx.section === "string") return [];

  const block = doc.lineBlocks[pl.line] ?? { kind: "outside" };

  // 1. マクロ仮引数（&NAME）
  if (block.kind === "macro" && ctx.section === "operand" && ctx.operand && MACRO_PARAM_PATTERN.test(ctx.operand.raw)) {
    const paramName = ctx.operand.raw;
    const def = block.block.paramMap.get(paramName);
    if (!def) return [];
    const results: Location[] = [];
    if (includeDeclaration) {
      results.push({ file, range: makeRange(def.line, def.start, def.end) });
    }
    for (const ref of block.block.paramRefs) {
      if (ref.name === paramName) {
        results.push({ file, range: makeRange(ref.line, ref.start, ref.end) });
      }
    }
    return results;
  }

  // 2. ユーザー定義マクロ名（定義行のラベル欄、または呼び出し行の opcode 欄）
  let targetMacro = ctx.section === "label" && pl.opcode?.text === "MACRO" && block.kind === "macro" ? block.block : undefined;
  if (!targetMacro && ctx.section === "opcode" && pl.opcode && block.kind === "program") {
    targetMacro = resolveUserMacroBeforeLine(snapshot, file, pl.line, pl.opcode.text);
  }
  if (targetMacro) {
    const results: Location[] = [];
    if (includeDeclaration) {
      results.push({
        file,
        range: makeRange(targetMacro.nameSpan.line, targetMacro.nameSpan.start, targetMacro.nameSpan.end),
      });
    }
    for (const prog of doc.programs) {
      for (const call of prog.macroCalls) {
        if (call.name === targetMacro.name && call.line > targetMacro.startLine) {
          results.push({ file, range: makeRange(call.line, call.start, call.end) });
        }
      }
    }
    return results;
  }

  // 3. プログラム内ラベル / 公開名
  if (ctx.section !== "label" && ctx.section !== "operand") return [];
  const target = resolveLabelTargetAtPosition(snapshot, file, pl, ctx.section, ctx.operand);
  if (!target) return [];

  const results: Location[] = [];
  const originDoc = snapshot.documents.get(target.originFile);
  const originProg = originDoc?.programs.find((p) => p.name === target.originProgram);
  if (!originProg) return [];

  if (includeDeclaration) {
    const def = originProg.labelMap.get(target.name);
    if (def) {
      results.push({ file: target.originFile, range: makeRange(def.line, def.start, def.end) });
    }
  }
  collectRefsInProgram(originProg, target.originFile, target.name, results);

  if (target.isPublic) {
    for (const scopeFile of getScopeFiles(snapshot, target.originFile)) {
      const scopeDoc = snapshot.documents.get(scopeFile);
      if (!scopeDoc) continue;
      for (const prog of scopeDoc.programs) {
        if (scopeFile === target.originFile && prog.name === target.originProgram) continue;
        // 他プログラムが同名のローカルラベルを独自定義している場合、そのプログラム内の参照は別物（8.2 節）
        if (prog.labelMap.has(target.name)) continue;
        collectRefsInProgram(prog, scopeFile, target.name, results);
      }
    }
  }

  return results;
}

/** アウトライン（Document Symbols、基本設計 8.3 節）。 */
export function getDocumentSymbols(snapshot: AnalysisSnapshot, file: string): DocumentSymbolNode[] {
  const doc = snapshot.documents.get(file);
  if (!doc) return [];

  const nodes: { sortLine: number; symbol: DocumentSymbolNode }[] = [];

  for (const prog of doc.programs) {
    const entryLinked = snapshot.linkedLabelMap.get(`${prog.name}:${prog.name}`);
    const progDetail = entryLinked ? formatHex4(entryLinked.address) : "";
    const children: DocumentSymbolNode[] = [];

    for (const lbl of prog.labels) {
      if (lbl.kind === "entry") continue;
      const symKind = lbl.kind === "data" ? "constant" : lbl.kind === "storage" ? "variable" : "key";
      const linked = snapshot.linkedLabelMap.get(`${prog.name}:${lbl.name}`);
      const detailParts: string[] = [];
      if (prog.globalSet.has(lbl.name)) detailParts.push("GLOBAL");
      if (linked) detailParts.push(formatHex4(linked.address));

      const lineLen = doc.lines[lbl.line]?.rawText.length ?? lbl.end;
      children.push({
        name: lbl.name,
        detail: detailParts.join(" · "),
        kind: symKind,
        range: makeRange(lbl.line, 0, lineLen),
        selectionRange: makeRange(lbl.line, lbl.start, lbl.end),
        children: [],
      });
    }

    const endLineLen = doc.lines[prog.endLine]?.rawText.length ?? 0;
    nodes.push({
      sortLine: prog.startLine,
      symbol: {
        name: prog.name,
        detail: progDetail,
        kind: "module",
        range: makeRange(prog.startLine, 0, endLineLen),
        selectionRange: makeRange(prog.entrySpan.line, prog.entrySpan.start, prog.entrySpan.end),
        children,
      },
    });
  }

  for (const macro of doc.macros) {
    const endLineLen = doc.lines[macro.endLine]?.rawText.length ?? 0;
    nodes.push({
      sortLine: macro.startLine,
      symbol: {
        name: macro.name,
        detail: macro.params.map((p) => p.name).join(", "),
        kind: "function",
        range: makeRange(macro.startLine, 0, endLineLen),
        selectionRange: makeRange(macro.nameSpan.line, macro.nameSpan.start, macro.nameSpan.end),
        children: [],
      },
    });
  }

  nodes.sort((a, b) => a.sortLine - b.sortLine);
  return nodes.map((n) => n.symbol);
}

/** 折りたたみ領域（START〜END、MACRO〜END、基本設計 3 章）。 */
export function getFoldingRanges(snapshot: AnalysisSnapshot, file: string): FoldingSpan[] {
  const doc = snapshot.documents.get(file);
  if (!doc) return [];

  const spans: FoldingSpan[] = [];
  for (const prog of doc.programs) {
    if (prog.endLine > prog.startLine) {
      spans.push({ startLine: prog.startLine, endLine: prog.endLine });
    }
  }
  for (const macro of doc.macros) {
    if (macro.endLine > macro.startLine) {
      spans.push({ startLine: macro.startLine, endLine: macro.endLine });
    }
  }
  spans.sort((a, b) => a.startLine - b.startLine);
  return spans;
}
