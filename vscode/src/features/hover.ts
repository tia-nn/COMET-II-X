// ホバー表示（基本設計 6 章）。

import { isLabelIdentifier, type MacroBlock } from "#/analysis/documentModel";
import { getCursorContext, type ParsedLine, type ParsedOperand } from "#/analysis/lineParser";
import {
  type AnalysisSnapshot,
  type ResolvedLabelInfo,
  resolveLabelInProgram,
  resolvePublicLabel,
  resolveUserMacroBeforeLine,
} from "#/analysis/workspaceIndex";
import {
  CONTROL_REG_OPS,
  CONTROL_REGISTER_MAP,
  type ControlRegisterSpec,
  DIRECTIVE_MAP,
  type DirectiveSpec,
  GENERAL_REGISTER_MAP,
  INSTRUCTION_MAP,
  type InstructionSpec,
  type RegisterSpec,
  STANDARD_MACRO_MAP,
  type StandardMacroSpec,
} from "#/data/reference";
import type { HoverResult, Position, Range } from "#/features/types";

const DECIMAL_NUM_PATTERN = /^[+-]?[0-9]+$/;
const HEX_NUM_PATTERN = /^#[0-9A-Fa-f]+$/;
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

function formatInstructionHover(spec: InstructionSpec): string {
  const lines: string[] = [];
  const privTag = spec.privileged ? " **（特権命令）**" : "";
  lines.push(`**${spec.mnemonic}**${privTag} — ${spec.summary}`);
  lines.push("");
  lines.push("| 書式 | ワード長 | 動作 |");
  lines.push("|---|---|---|");
  for (const v of spec.variants) {
    lines.push(`| \`${v.syntax}\` | ${v.words} ワード | ${v.operation} |`);
  }
  lines.push("");
  lines.push(`- **FR（フラグ）**: ${spec.flags}`);
  if (spec.privileged) {
    lines.push("- **特権制限**: ユーザーモード（PL = 1）で実行すると特権違反（ベクタ 1 番）になります。");
  }
  return lines.join("\n");
}

function formatDirectiveHover(spec: DirectiveSpec): string {
  return [`**${spec.name}**（アセンブラ命令）`, "", `- **書式**: \`${spec.syntax}\``, `- **役割**: ${spec.role}`, `- **制限**: ${spec.constraints}`].join("\n");
}

function formatStandardMacroHover(spec: StandardMacroSpec): string {
  return [
    `**${spec.name}**（標準マクロ・${spec.words} ワード）`,
    "",
    `- **書式**: \`${spec.syntax}\``,
    `- **概要**: ${spec.summary}`,
    `- **展開**: \`${spec.expansion}\``,
  ].join("\n");
}

function formatUserMacroHover(macro: MacroBlock, file: string): string {
  const paramStr = macro.params.length > 0 ? macro.params.map((p) => p.name).join(", ") : "（なし）";
  const bodyCode = macro.bodyLines.length > 0 ? macro.bodyLines.join("\n") : "; (空の本体)";
  return [
    `**${macro.name}**（ユーザー定義マクロ）`,
    "",
    `- **仮引数**: \`${paramStr}\``,
    `- **定義位置**: ${file}:${macro.startLine + 1}`,
    "",
    "```casl2x",
    bodyCode,
    "```",
  ].join("\n");
}

function formatRegisterHover(reg: RegisterSpec): string {
  return `**${reg.name}**（汎用レジスタ）\n\n${reg.description}`;
}

function formatControlRegisterHover(cr: ControlRegisterSpec): string {
  return [`**${cr.name}**（制御レジスタ #${cr.number}）`, "", `- **ビット幅**: ${cr.bits}`, `- **役割**: ${cr.description}`].join("\n");
}

function formatLabelHover(info: ResolvedLabelInfo): string {
  const kindText = info.kind === "entry" ? "入口名（START）" : info.kind === "global" ? "GLOBAL 公開ラベル" : "ローカルラベル";
  const lines = [
    `**${info.name}**（ラベル）`,
    "",
    `- **プログラム**: \`${info.program}\``,
    `- **種別**: ${kindText}`,
    `- **定義位置**: ${info.file}:${info.line + 1}`,
  ];
  if (info.address !== undefined) {
    lines.push(`- **解決番地**: \`${formatHex4(info.address)}\``);
  }
  return lines.join("\n");
}

function formatNumberHover(raw: string, opText: string | undefined, opIndex: number): string | undefined {
  const isOrgOrDs = (opText === "ORG" || opText === "DS") && opIndex === 0;
  let parsedValue: number | undefined;
  let isValidFormat = true;

  if (DECIMAL_NUM_PATTERN.test(raw)) {
    parsedValue = Number.parseInt(raw, 10);
  } else if (HEX_NUM_PATTERN.test(raw)) {
    parsedValue = Number.parseInt(raw.slice(1), 16);
    if (raw.length !== 5) {
      isValidFormat = false;
    }
  } else {
    return undefined;
  }

  if (!Number.isFinite(parsedValue)) return undefined;

  const low16 = parsedValue & 0xffff;
  const signed16 = low16 >= 0x8000 ? low16 - 0x10000 : low16;
  const lines = [
    `**数値定数** \`${raw}\``,
    "",
    "| 表現 | 値 |",
    "|---|---|",
    `| 16 進（下位 16 ビット） | \`${formatHex4(low16)}\` |`,
    `| 符号なし 10 進 | ${low16} |`,
    `| 符号付き 10 進 | ${signed16} |`,
  ];

  if (isOrgOrDs) {
    lines.push("");
    lines.push(`※ \`${opText}\` のオペランドでは下位 16 ビットへの丸めを行わず、そのままの値（${parsedValue}）として扱います。`);
  } else if (!isValidFormat) {
    lines.push("");
    lines.push("※ 16 進定数は `#` の後に 4 桁ちょうどで書く必要があります。");
  }

  return lines.join("\n");
}

function getOperandHover(snapshot: AnalysisSnapshot, file: string, pl: ParsedLine, op: ParsedOperand): HoverResult | null {
  const doc = snapshot.documents.get(file);
  if (!doc) return null;
  const block = doc.lineBlocks[pl.line] ?? { kind: "outside" };
  const opText = pl.opcode?.text;
  const range = makeRange(pl.line, op.start, op.end);

  // リテラル（=定数）の場合、文字定数リテラルならホバーを出さない
  if (op.isLiteral && op.valueText.startsWith("'")) {
    return null;
  }

  // `=` 直後の数値定数
  if (op.isLiteral) {
    const numMd = formatNumberHover(op.valueText, opText, op.index);
    return numMd ? { markdown: numMd, range } : null;
  }

  // 文字定数はホバーを出さない
  if (op.raw.startsWith("'")) {
    return null;
  }

  // LDC / STC の第 2 オペランド位置の制御レジスタ
  if (opText !== undefined && CONTROL_REG_OPS.has(opText) && op.index === 1) {
    const cr = CONTROL_REGISTER_MAP.get(op.raw);
    if (cr) {
      return { markdown: formatControlRegisterHover(cr), range };
    }
  }

  // 汎用レジスタ（MACRO 行や START 行以外でも GR0〜GR7 として案内）
  const reg = GENERAL_REGISTER_MAP.get(op.raw);
  if (reg) {
    return { markdown: formatRegisterHover(reg), range };
  }

  // マクロ仮引数（MACRO 定義行およびマクロ本体内）
  if (block.kind === "macro" && MACRO_PARAM_PATTERN.test(op.raw)) {
    const def = block.block.paramMap.get(op.raw);
    if (def) {
      return {
        markdown: `**${op.raw}**（マクロ \`${block.block.name}\` の仮引数）\n\n- **定義位置**: ${file}:${def.line + 1}`,
        range,
      };
    }
  }

  // 数値定数（10 進・16 進）
  const numMd = formatNumberHover(op.raw, opText, op.index);
  if (numMd) {
    return { markdown: numMd, range };
  }

  // ラベル参照
  if (isLabelIdentifier(op.raw)) {
    if (block.kind === "program") {
      const resolved = resolveLabelInProgram(snapshot, file, block.block.name, op.raw);
      if (resolved) {
        return { markdown: formatLabelHover(resolved), range };
      }
    } else if (block.kind === "macro") {
      const resolved = resolvePublicLabel(snapshot, file, op.raw);
      if (resolved) {
        return { markdown: formatLabelHover(resolved), range };
      }
    }
  }

  return null;
}

/** 指定位置のホバー表示用 Markdown と対象範囲を返す。対象外の場合は null。 */
export function getHover(snapshot: AnalysisSnapshot, file: string, position: Position): HoverResult | null {
  const doc = snapshot.documents.get(file);
  if (!doc) return null;
  const pl = doc.lines[position.line];
  if (!pl) return null;

  const ctx = getCursorContext(pl, position.character);
  if (ctx.section === "comment" || ctx.section === "string") {
    return null;
  }

  if (ctx.section === "opcode" && pl.opcode) {
    const opText = pl.opcode.text;
    const range = makeRange(pl.line, pl.opcode.start, pl.opcode.end);

    const inst = INSTRUCTION_MAP.get(opText);
    if (inst) return { markdown: formatInstructionHover(inst), range };

    const dir = DIRECTIVE_MAP.get(opText);
    if (dir) return { markdown: formatDirectiveHover(dir), range };

    const stdMacro = STANDARD_MACRO_MAP.get(opText);
    if (stdMacro) return { markdown: formatStandardMacroHover(stdMacro), range };

    const userMacro = resolveUserMacroBeforeLine(snapshot, file, pl.line, opText);
    if (userMacro) return { markdown: formatUserMacroHover(userMacro, file), range };

    return null;
  }

  if (ctx.section === "label" && pl.label) {
    const range = makeRange(pl.line, pl.label.start, pl.label.end);
    const block = doc.lineBlocks[pl.line] ?? { kind: "outside" };
    if (pl.opcode?.text === "MACRO" && block.kind === "macro") {
      return { markdown: formatUserMacroHover(block.block, file), range };
    }
    if (block.kind === "program") {
      const resolved = resolveLabelInProgram(snapshot, file, block.block.name, pl.label.text);
      if (resolved) {
        return { markdown: formatLabelHover(resolved), range };
      }
    }
    return null;
  }

  if (ctx.section === "operand" && ctx.operand) {
    return getOperandHover(snapshot, file, pl, ctx.operand);
  }

  return null;
}
