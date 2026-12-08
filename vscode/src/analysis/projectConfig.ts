// project.json のパースと検証（基本設計 2.1・2.2 節）。

import { splitLines } from "#/analysis/lineParser";

export const PROJECT_FORMAT = "comet2x-project";
export const PROJECT_VERSION = 1;

export type FileCheckResult = "file" | "dir" | "missing";

export interface ProjectConfigDiagnostic {
  readonly line: number;
  readonly startCol: number;
  readonly endCol: number;
  readonly message: string;
}

export interface ProjectConfigSuccess {
  readonly ok: true;
  readonly link: readonly string[];
  readonly diagnostics: readonly [];
}

export interface ProjectConfigFailure {
  readonly ok: false;
  readonly link: readonly string[];
  readonly diagnostics: readonly ProjectConfigDiagnostic[];
}

export type ProjectConfigResult = ProjectConfigSuccess | ProjectConfigFailure;

/** 相対パスが安全かつ project.json 用の `/` 区切り規約に沿うか判定する。 */
export function validateRelativeLinkPath(relPath: string): string | undefined {
  if (relPath === "") {
    return "link に空のパスは指定できません";
  }
  if (relPath.startsWith("/") || relPath.endsWith("/")) {
    return `link のパス「${relPath}」は先頭・末尾に / を付けない相対パスにしてください`;
  }
  if (relPath.includes("\\")) {
    return `link のパス「${relPath}」に \\ は使えません（/ 区切りにしてください）`;
  }
  const segments = relPath.split("/");
  for (const seg of segments) {
    if (seg === "" || seg === "." || seg === "..") {
      return `link のパス「${relPath}」に不正なパス要素（空・.・..）が含まれています`;
    }
  }
  return undefined;
}

/** テキスト中から JSON 文字列リテラルまたはキーの位置（0 始まり行・列）を検索する。 */
function findTokenRange(text: string, token: string): { line: number; startCol: number; endCol: number } {
  const lines = splitLines(text);
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const col = lines[lineIdx].indexOf(token);
    if (col >= 0) {
      return { line: lineIdx, startCol: col, endCol: col + token.length };
    }
  }
  return { line: 0, startCol: 0, endCol: lines[0]?.length ?? 0 };
}

function makeFallbackDiag(text: string, message: string, searchToken?: string): ProjectConfigDiagnostic {
  if (searchToken !== undefined) {
    const pos = findTokenRange(text, searchToken);
    return { ...pos, message };
  }
  const firstLineLen = splitLines(text)[0]?.length ?? 0;
  return { line: 0, startCol: 0, endCol: firstLineLen, message };
}

/**
 * project.json の内容を検証し、link 配列または診断エラーを返す。
 * 異常が 1 つでもあれば ok: false とし、Casl2x.build は走らせない（基本設計 2.2 節）。
 */
export function parseAndValidateProjectConfig(text: string, checkFile: (relPath: string) => FileCheckResult): ProjectConfigResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      link: [],
      diagnostics: [makeFallbackDiag(text, `project.json の JSON 解析に失敗しました: ${reason}`)],
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      link: [],
      diagnostics: [makeFallbackDiag(text, "project.json は JSON オブジェクトである必要があります")],
    };
  }

  const record = parsed as Record<string, unknown>;
  const diagnostics: ProjectConfigDiagnostic[] = [];

  if (record.format !== PROJECT_FORMAT) {
    diagnostics.push(makeFallbackDiag(text, `format は "${PROJECT_FORMAT}" である必要があります`, '"format"'));
  }

  if (record.version !== PROJECT_VERSION) {
    diagnostics.push(makeFallbackDiag(text, `version は ${PROJECT_VERSION} である必要があります`, '"version"'));
  }

  if (!Array.isArray(record.link) || !record.link.every((item): item is string => typeof item === "string")) {
    diagnostics.push(makeFallbackDiag(text, "link は文字列の配列である必要があります", '"link"'));
    return { ok: false, link: [], diagnostics };
  }

  if (diagnostics.length > 0) {
    return { ok: false, link: [], diagnostics };
  }

  const link: string[] = [];
  for (const relPath of record.link) {
    const pathError = validateRelativeLinkPath(relPath);
    if (pathError !== undefined) {
      diagnostics.push(makeFallbackDiag(text, pathError, JSON.stringify(relPath)));
      continue;
    }

    const status = checkFile(relPath);
    if (status === "missing") {
      diagnostics.push(makeFallbackDiag(text, `link に指定されたファイルが見つかりません: ${relPath}`, JSON.stringify(relPath)));
      continue;
    }
    if (status === "dir") {
      diagnostics.push(makeFallbackDiag(text, `link に指定されたパスはディレクトリです（ファイルを指定してください）: ${relPath}`, JSON.stringify(relPath)));
      continue;
    }

    link.push(relPath);
  }

  if (diagnostics.length > 0) {
    return { ok: false, link: [], diagnostics };
  }

  return { ok: true, link, diagnostics: [] };
}
