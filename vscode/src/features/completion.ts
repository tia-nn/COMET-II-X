// 文脈に応じた入力補完（基本設計 7 章）。

import { getCursorContext, type ParsedLine, type ParsedOperand } from "#/analysis/lineParser";
import {
  type AnalysisSnapshot,
  collectAddressCandidates,
  getScopeFiles,
  listUserMacrosBeforeLine,
  resolveUserMacroBeforeLine,
} from "#/analysis/workspaceIndex";
import {
  CONTROL_REG_OPS,
  CONTROL_REGISTERS,
  DIRECTIVE_MAP,
  GENERAL_REGISTERS,
  IN_PROGRAM_DIRECTIVES,
  INSTRUCTION_MAP,
  INSTRUCTIONS,
  OUTSIDE_BLOCK_DIRECTIVES,
  R1R2_OR_RADRX_OPS,
  STANDARD_MACROS,
} from "#/data/reference";
import type { CompletionCandidate, Position, Range } from "#/features/types";

function makeRegisterCandidates(includeGr0: boolean): CompletionCandidate[] {
  return GENERAL_REGISTERS.filter((r) => includeGr0 || r.name !== "GR0").map((r, idx) => ({
    label: r.name,
    kind: "register" as const,
    detail: "汎用レジスタ",
    documentation: r.description,
    sortText: `1_${idx}_${r.name}`,
  }));
}

function makeControlRegisterCandidates(): CompletionCandidate[] {
  return CONTROL_REGISTERS.map((cr, idx) => ({
    label: cr.name,
    kind: "control-register" as const,
    detail: `制御レジスタ #${cr.number}`,
    documentation: `${cr.bits} — ${cr.description}`,
    sortText: `1_${idx}_${cr.name}`,
  }));
}

function makeAddressCandidates(snapshot: AnalysisSnapshot, file: string, programName: string): CompletionCandidate[] {
  return collectAddressCandidates(snapshot, file, programName).map((c) => ({
    label: c.name,
    kind: "label" as const,
    detail: c.detail,
    sortText: `${c.isLocal ? "2" : "3"}_${c.name}`,
  }));
}

function makePublicLabelCandidatesForMacro(snapshot: AnalysisSnapshot, file: string): CompletionCandidate[] {
  const seen = new Set<string>();
  const result: CompletionCandidate[] = [];
  for (const scopeFile of getScopeFiles(snapshot, file)) {
    const doc = snapshot.documents.get(scopeFile);
    if (!doc) continue;
    for (const prog of doc.programs) {
      if (!seen.has(prog.name)) {
        seen.add(prog.name);
        result.push({
          label: prog.name,
          kind: "label",
          detail: `${prog.name} (入口名 / ${scopeFile})`,
          sortText: `3_${prog.name}`,
        });
      }
      for (const g of prog.globals) {
        if (seen.has(g.name) || !prog.labelMap.has(g.name)) continue;
        seen.add(g.name);
        result.push({
          label: g.name,
          kind: "label",
          detail: `${prog.name} (GLOBAL / ${scopeFile})`,
          sortText: `3_${g.name}`,
        });
      }
    }
  }
  return result;
}

function getOpcodeCompletions(snapshot: AnalysisSnapshot, file: string, line: number, blockKind: "program" | "macro" | "outside"): CompletionCandidate[] {
  if (blockKind === "outside") {
    return OUTSIDE_BLOCK_DIRECTIVES.map((name) => {
      const dir = DIRECTIVE_MAP.get(name);
      return {
        label: name,
        kind: "directive" as const,
        detail: "アセンブラ命令",
        documentation: dir?.role,
      };
    });
  }

  const items: CompletionCandidate[] = [];
  for (const inst of INSTRUCTIONS) {
    items.push({
      label: inst.mnemonic,
      kind: "instruction",
      detail: inst.privileged ? "特権命令" : "機械語命令",
      documentation: inst.summary,
      sortText: `1_${inst.mnemonic}`,
    });
  }

  if (blockKind === "macro") {
    const endDir = DIRECTIVE_MAP.get("END");
    items.push({
      label: "END",
      kind: "directive",
      detail: "アセンブラ命令",
      documentation: endDir?.role,
      sortText: "2_END",
    });
    return items;
  }

  // プログラム内: アセンブラ命令 + 標準マクロ + 前方定義のユーザーマクロ
  for (const name of IN_PROGRAM_DIRECTIVES) {
    const dir = DIRECTIVE_MAP.get(name);
    items.push({
      label: name,
      kind: "directive",
      detail: "アセンブラ命令",
      documentation: dir?.role,
      sortText: `2_${name}`,
    });
  }

  for (const sm of STANDARD_MACROS) {
    items.push({
      label: sm.name,
      kind: "macro",
      detail: "標準マクロ",
      documentation: sm.summary,
      sortText: `3_${sm.name}`,
    });
  }

  for (const um of listUserMacrosBeforeLine(snapshot, file, line)) {
    const params = um.params.map((p) => p.name).join(",");
    items.push({
      label: um.name,
      kind: "macro",
      detail: params ? `マクロ (${params})` : "マクロ",
      sortText: `4_${um.name}`,
    });
  }

  return items;
}

function getOperandCompletions(
  snapshot: AnalysisSnapshot,
  file: string,
  pl: ParsedLine,
  operand: ParsedOperand | undefined,
  cursorCharacter: number,
): CompletionCandidate[] {
  const doc = snapshot.documents.get(file);
  if (!doc) return [];
  const block = doc.lineBlocks[pl.line] ?? { kind: "outside" };
  const opText = pl.opcode?.text;
  if (!opText) return [];

  // `START`・`MACRO`・`END`・`ORG`・`DS` 等、文脈ごとの処理
  if (opText === "MACRO") {
    return [];
  }

  const opIndex = operand?.index ?? 0;
  const isLiteralPrefix = operand?.isLiteral ?? false;
  const items: CompletionCandidate[] = [];

  if (!isLiteralPrefix) {
    if (opText === "START") {
      if (opIndex === 0 && block.kind === "program") {
        for (const lbl of block.block.labels) {
          if (lbl.name === block.block.name) continue;
          items.push({
            label: lbl.name,
            kind: "label",
            detail: `${block.block.name} (実行開始番地候補)`,
            sortText: `2_${lbl.name}`,
          });
        }
      }
    } else if (opText === "GLOBAL") {
      if (block.kind === "program") {
        for (const lbl of block.block.labels) {
          items.push({
            label: lbl.name,
            kind: "label",
            detail: `${block.block.name} (定義済みラベル)`,
            sortText: `2_${lbl.name}`,
          });
        }
      }
    } else if (opText === "DC") {
      if (block.kind === "program") {
        items.push(...makeAddressCandidates(snapshot, file, block.block.name));
      }
    } else if (opText === "ORG" || opText === "DS") {
      // 数値定数のみ受け付ける位置
    } else if (CONTROL_REG_OPS.has(opText)) {
      if (opIndex === 0) {
        items.push(...makeRegisterCandidates(true));
      } else if (opIndex === 1) {
        items.push(...makeControlRegisterCandidates());
      }
    } else {
      const inst = INSTRUCTION_MAP.get(opText);
      if (inst) {
        const forms = new Set(inst.variants.map((v) => v.form));
        if (forms.has("R")) {
          if (opIndex === 0) items.push(...makeRegisterCandidates(true));
        } else if (R1R2_OR_RADRX_OPS.has(opText)) {
          if (opIndex === 0) {
            items.push(...makeRegisterCandidates(true));
          } else if (opIndex === 1) {
            items.push(...makeRegisterCandidates(true));
            if (block.kind === "program") {
              items.push(...makeAddressCandidates(snapshot, file, block.block.name));
            } else if (block.kind === "macro") {
              items.push(...makePublicLabelCandidatesForMacro(snapshot, file));
            }
          } else if (opIndex === 2) {
            items.push(...makeRegisterCandidates(false));
          }
        } else if (forms.has("RAdrX")) {
          if (opIndex === 0) {
            items.push(...makeRegisterCandidates(true));
          } else if (opIndex === 1) {
            if (block.kind === "program") {
              items.push(...makeAddressCandidates(snapshot, file, block.block.name));
            } else if (block.kind === "macro") {
              items.push(...makePublicLabelCandidatesForMacro(snapshot, file));
            }
          } else if (opIndex === 2) {
            items.push(...makeRegisterCandidates(false));
          }
        } else if (forms.has("AdrX")) {
          if (opIndex === 0) {
            if (block.kind === "program") {
              items.push(...makeAddressCandidates(snapshot, file, block.block.name));
            } else if (block.kind === "macro") {
              items.push(...makePublicLabelCandidatesForMacro(snapshot, file));
            }
          } else if (opIndex === 1) {
            items.push(...makeRegisterCandidates(false));
          }
        }
      } else if (block.kind === "program") {
        // ユーザー定義マクロ呼び出しの実引数
        const userMacro = resolveUserMacroBeforeLine(snapshot, file, pl.line, opText);
        if (userMacro) {
          items.push(...makeRegisterCandidates(true));
          items.push(...makeAddressCandidates(snapshot, file, block.block.name));
        }
      }
    }
  }

  // マクロ本体内の任意オペランド位置では `&仮引数` も提示する（基本設計 7.2 節）
  if (block.kind === "macro" && block.block.params.length > 0 && !isLiteralPrefix) {
    let replaceRange: Range | undefined;
    if (operand && operand.raw.startsWith("&")) {
      replaceRange = {
        start: { line: pl.line, character: operand.start },
        end: { line: pl.line, character: Math.max(cursorCharacter, operand.end) },
      };
    }
    for (const p of block.block.params) {
      items.push({
        label: p.name,
        kind: "parameter",
        detail: `マクロ ${block.block.name} の仮引数`,
        sortText: `0_${p.name}`,
        replaceRange,
      });
    }
  }

  return items;
}

/** 指定位置での入力補完候補一覧を返す。 */
export function getCompletions(snapshot: AnalysisSnapshot, file: string, position: Position): CompletionCandidate[] {
  const doc = snapshot.documents.get(file);
  if (!doc) return [];
  const pl = doc.lines[position.line];
  if (!pl) return [];

  const ctx = getCursorContext(pl, position.character);
  if (ctx.section === "comment" || ctx.section === "string" || ctx.section === "label" || ctx.section === "before-opcode") {
    return [];
  }

  const block = doc.lineBlocks[pl.line] ?? { kind: "outside" };

  if (ctx.section === "opcode") {
    return getOpcodeCompletions(snapshot, file, pl.line, block.kind);
  }

  if (ctx.section === "operand") {
    return getOperandCompletions(snapshot, file, pl, ctx.operand, position.character);
  }

  return [];
}
