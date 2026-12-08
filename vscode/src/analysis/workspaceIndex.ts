// プロジェクトモード・単一ファイルモードの解析スナップショット管理。

import { convertCasl2xErrors, type DiagnosticItem } from "#/analysis/diagnostics";
import { type DocumentModel, type LabelDefinition, type MacroBlock, parseDocument } from "#/analysis/documentModel";
import { type FileCheckResult, parseAndValidateProjectConfig } from "#/analysis/projectConfig";
import { Casl2x, type Casl2xLabel, type Casl2xProgram, type Casl2xSource } from "#/core/index";

export interface ResolvedLabelInfo {
  readonly name: string;
  readonly program: string;
  readonly file: string;
  /** 0 始まりの行番号。 */
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly kind: "entry" | "global" | "local";
  /** リンク成功時の解決番地（0〜0xFFFF）。未リンク・リンクエラー時は undefined。 */
  readonly address?: number;
}

export interface AnalysisSnapshot {
  readonly mode: "project" | "single";
  /** project.json 相対パス（または単一ファイル名）→ DocumentModel。 */
  readonly documents: ReadonlyMap<string, DocumentModel>;
  /** project.json の `link` に含まれる順序リスト（単一ファイル時は空）。 */
  readonly linkFiles: readonly string[];
  readonly linkSet: ReadonlySet<string>;
  /** リンク結果（成功時のみ要素が入る）。 */
  readonly linkedLabels: readonly Casl2xLabel[];
  readonly linkedPrograms: readonly Casl2xProgram[];
  /** (program + ":" + name) -> Casl2xLabel */
  readonly linkedLabelMap: ReadonlyMap<string, Casl2xLabel>;
  /** ファイルごとの診断情報（`""` キーは project.json 宛て）。 */
  readonly diagnosticsByFile: ReadonlyMap<string, readonly DiagnosticItem[]>;
}

export interface BuildProjectSnapshotInput {
  readonly configText: string;
  readonly checkFile: (relPath: string) => FileCheckResult;
  readonly readFile: (relPath: string) => string;
  /** 開いているが link に含まれていないプロジェクト内 .cas ファイル群。 */
  readonly unlinkedOpenFiles?: readonly Casl2xSource[];
}

function labelKey(program: string, name: string): string {
  return `${program}:${name}`;
}

function pushDiagnostic(map: Map<string, DiagnosticItem[]>, file: string, item: DiagnosticItem): void {
  const list = map.get(file);
  if (list) list.push(item);
  else map.set(file, [item]);
}

/** 単一ファイルモードのスナップショットを構築する（Casl2x.assemble で検査）。 */
export function buildSingleFileSnapshot(source: Casl2xSource): AnalysisSnapshot {
  const doc = parseDocument(source.name, source.text);
  const documents = new Map<string, DocumentModel>([[source.name, doc]]);
  const res = Casl2x.assemble(source);
  const diagItems = convertCasl2xErrors(res.errors, (f) => (f === source.name ? source.text : undefined));
  const diagnosticsByFile = new Map<string, DiagnosticItem[]>();
  for (const item of diagItems) {
    pushDiagnostic(diagnosticsByFile, item.file || source.name, item);
  }

  return {
    mode: "single",
    documents,
    linkFiles: [],
    linkSet: new Set(),
    linkedLabels: [],
    linkedPrograms: [],
    linkedLabelMap: new Map(),
    diagnosticsByFile,
  };
}

/**
 * プロジェクトモードのスナップショットを構築する。
 * project.json が不正または参照不能ファイルを含む場合は project.json への診断のみ返し、Casl2x.build は呼ばない。
 */
export function buildProjectSnapshot(input: BuildProjectSnapshotInput): AnalysisSnapshot {
  const documents = new Map<string, DocumentModel>();
  const textByFile = new Map<string, string>();
  const diagnosticsByFile = new Map<string, DiagnosticItem[]>();

  const configResult = parseAndValidateProjectConfig(input.configText, input.checkFile);

  // 未リンクの開いているファイルも DocumentModel 構築＋個別 assemble 検査を行う
  const unlinkedSources = input.unlinkedOpenFiles ?? [];

  if (!configResult.ok) {
    for (const d of configResult.diagnostics) {
      pushDiagnostic(diagnosticsByFile, "", {
        file: "",
        line: d.line,
        startCol: d.startCol,
        endCol: d.endCol,
        message: d.message,
        severity: "error",
        source: "casl2x",
      });
    }
    for (const src of unlinkedSources) {
      textByFile.set(src.name, src.text);
      documents.set(src.name, parseDocument(src.name, src.text));
      const asmRes = Casl2x.assemble(src);
      for (const item of convertCasl2xErrors(asmRes.errors, (f) => textByFile.get(f))) {
        pushDiagnostic(diagnosticsByFile, item.file || src.name, item);
      }
    }
    return {
      mode: "project",
      documents,
      linkFiles: [],
      linkSet: new Set(),
      linkedLabels: [],
      linkedPrograms: [],
      linkedLabelMap: new Map(),
      diagnosticsByFile,
    };
  }

  const linkFiles = [...configResult.link];
  const linkSet = new Set(linkFiles);
  const sources: Casl2xSource[] = [];

  for (const relPath of linkFiles) {
    const text = input.readFile(relPath);
    textByFile.set(relPath, text);
    documents.set(relPath, parseDocument(relPath, text));
    sources.push({ name: relPath, text });
  }

  const buildRes = Casl2x.build(sources);
  for (const item of convertCasl2xErrors(buildRes.errors, (f) => textByFile.get(f))) {
    pushDiagnostic(diagnosticsByFile, item.file, item);
  }

  // link 対象外の開いているファイルは個別に Casl2x.assemble で検査（基本設計 2.2 節）
  for (const src of unlinkedSources) {
    if (linkSet.has(src.name)) continue;
    textByFile.set(src.name, src.text);
    documents.set(src.name, parseDocument(src.name, src.text));
    const asmRes = Casl2x.assemble(src);
    for (const item of convertCasl2xErrors(asmRes.errors, (f) => textByFile.get(f))) {
      pushDiagnostic(diagnosticsByFile, item.file || src.name, item);
    }
  }

  const linkedLabelMap = new Map<string, Casl2xLabel>();
  for (const lbl of buildRes.labels) {
    linkedLabelMap.set(labelKey(lbl.program, lbl.name), lbl);
  }

  return {
    mode: "project",
    documents,
    linkFiles,
    linkSet,
    linkedLabels: buildRes.labels,
    linkedPrograms: buildRes.programs,
    linkedLabelMap,
    diagnosticsByFile,
  };
}

/** 探索対象の他ファイル名（リンク対象ファイルなら link 順の全ファイル、対象外・単一なら自ファイルのみ）。 */
export function getScopeFiles(snapshot: AnalysisSnapshot, currentFile: string): readonly string[] {
  if (snapshot.mode === "project" && snapshot.linkSet.has(currentFile)) {
    return snapshot.linkFiles;
  }
  return snapshot.documents.has(currentFile) ? [currentFile] : [];
}

function toResolvedLabelInfo(
  snapshot: AnalysisSnapshot,
  file: string,
  programName: string,
  def: LabelDefinition,
  kind: "entry" | "global" | "local",
): ResolvedLabelInfo {
  const linked = snapshot.linkedLabelMap.get(labelKey(programName, def.name));
  return {
    name: def.name,
    program: programName,
    file,
    line: def.line,
    start: def.start,
    end: def.end,
    kind,
    address: linked?.address,
  };
}

/**
 * プログラム内のラベル参照を解決する（基本設計 6 章・8.1 節）。
 * 1. 同プログラム内の定義
 * 2. 見つからなければ探索範囲内の他プログラムの公開名（entry / global）
 */
export function resolveLabelInProgram(
  snapshot: AnalysisSnapshot,
  currentFile: string,
  currentProgramName: string,
  labelName: string,
): ResolvedLabelInfo | undefined {
  const currentDoc = snapshot.documents.get(currentFile);
  if (currentDoc) {
    const prog = currentDoc.programs.find((p) => p.name === currentProgramName);
    if (prog) {
      const localDef = prog.labelMap.get(labelName);
      if (localDef) {
        const kind: "entry" | "global" | "local" = localDef.kind === "entry" ? "entry" : prog.globalSet.has(labelName) ? "global" : "local";
        return toResolvedLabelInfo(snapshot, currentFile, prog.name, localDef, kind);
      }
    }
  }

  // 他プログラムの公開名を探索
  for (const scopeFile of getScopeFiles(snapshot, currentFile)) {
    const doc = snapshot.documents.get(scopeFile);
    if (!doc) continue;
    for (const prog of doc.programs) {
      if (scopeFile === currentFile && prog.name === currentProgramName) continue;
      if (prog.name === labelName) {
        const entryDef = prog.labelMap.get(labelName);
        if (entryDef) {
          return toResolvedLabelInfo(snapshot, scopeFile, prog.name, entryDef, "entry");
        }
      }
      if (prog.globalSet.has(labelName)) {
        const globalDef = prog.labelMap.get(labelName);
        if (globalDef) {
          return toResolvedLabelInfo(snapshot, scopeFile, prog.name, globalDef, "global");
        }
      }
    }
  }

  return undefined;
}

/**
 * マクロ本体などのプログラム外の文脈から公開名を解決する（他プログラムの公開名のみ探索）。
 */
export function resolvePublicLabel(snapshot: AnalysisSnapshot, currentFile: string, labelName: string): ResolvedLabelInfo | undefined {
  for (const scopeFile of getScopeFiles(snapshot, currentFile)) {
    const doc = snapshot.documents.get(scopeFile);
    if (!doc) continue;
    for (const prog of doc.programs) {
      if (prog.name === labelName) {
        const entryDef = prog.labelMap.get(labelName);
        if (entryDef) return toResolvedLabelInfo(snapshot, scopeFile, prog.name, entryDef, "entry");
      }
      if (prog.globalSet.has(labelName)) {
        const globalDef = prog.labelMap.get(labelName);
        if (globalDef) return toResolvedLabelInfo(snapshot, scopeFile, prog.name, globalDef, "global");
      }
    }
  }
  return undefined;
}

/** 同一ファイル内で指定行より前に定義されたユーザー定義マクロを取得する。 */
export function resolveUserMacroBeforeLine(snapshot: AnalysisSnapshot, file: string, line: number, macroName: string): MacroBlock | undefined {
  const doc = snapshot.documents.get(file);
  if (!doc) return undefined;
  let found: MacroBlock | undefined;
  for (const m of doc.macros) {
    if (m.startLine < line && m.name === macroName) {
      found = m;
    }
  }
  return found;
}

/** 同一ファイル内で指定行より前に定義されたユーザー定義マクロ一覧を返す。 */
export function listUserMacrosBeforeLine(snapshot: AnalysisSnapshot, file: string, line: number): MacroBlock[] {
  const doc = snapshot.documents.get(file);
  if (!doc) return [];
  return doc.macros.filter((m) => m.startLine < line);
}

/** 補完用のアドレス候補（現在プログラム内ラベル ＋ 他プログラムの公開名、ローカル優先）。 */
export interface AddressCandidate {
  readonly name: string;
  readonly detail: string;
  readonly isLocal: boolean;
}

export function collectAddressCandidates(snapshot: AnalysisSnapshot, currentFile: string, currentProgramName: string): AddressCandidate[] {
  const seen = new Set<string>();
  const candidates: AddressCandidate[] = [];

  const currentDoc = snapshot.documents.get(currentFile);
  const currentProg = currentDoc?.programs.find((p) => p.name === currentProgramName);

  if (currentProg) {
    for (const lbl of currentProg.labels) {
      if (seen.has(lbl.name)) continue;
      seen.add(lbl.name);
      const kindLabel = lbl.kind === "entry" ? "入口名" : currentProg.globalSet.has(lbl.name) ? "GLOBAL" : "ローカル";
      candidates.push({
        name: lbl.name,
        detail: `${currentProg.name} (${kindLabel})`,
        isLocal: true,
      });
    }
  }

  for (const scopeFile of getScopeFiles(snapshot, currentFile)) {
    const doc = snapshot.documents.get(scopeFile);
    if (!doc) continue;
    for (const prog of doc.programs) {
      if (scopeFile === currentFile && prog.name === currentProgramName) continue;
      if (!seen.has(prog.name)) {
        seen.add(prog.name);
        candidates.push({
          name: prog.name,
          detail: `${prog.name} (入口名 / ${scopeFile})`,
          isLocal: false,
        });
      }
      for (const g of prog.globals) {
        if (seen.has(g.name) || !prog.labelMap.has(g.name)) continue;
        seen.add(g.name);
        candidates.push({
          name: g.name,
          detail: `${prog.name} (GLOBAL / ${scopeFile})`,
          isLocal: false,
        });
      }
    }
  }

  return candidates;
}
