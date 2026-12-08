// VS Code ワークスペース上の project.json 探索・相対パス変換・バッファ優先読み取り。

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

export interface LocatedProjectConfig {
  readonly configPath: string;
  readonly configUri: vscode.Uri;
  readonly projectRoot: string;
}

/** 開いているエディタバッファまたはディスク上に指定パスのファイルが存在するか。 */
function existsAsFileOrOpenDoc(absPath: string): boolean {
  const normalized = path.resolve(absPath);
  for (const doc of vscode.workspace.textDocuments) {
    if (doc.uri.scheme === "file" && path.resolve(doc.uri.fsPath) === normalized) {
      return true;
    }
  }
  try {
    return fs.statSync(normalized).isFile();
  } catch {
    return false;
  }
}

/**
 * 対象 URI の親ディレクトリを遡り、最初に見つかった設定ファイル（既定: project.json）を返す。
 * ワークスペース内ならワークスペースルートまで、ワークスペース外なら親 1 階層まで探索する。
 */
export function findProjectConfig(uri: vscode.Uri, configFileName: string): LocatedProjectConfig | undefined {
  if (uri.scheme !== "file" || !configFileName) {
    return undefined;
  }

  const targetPath = path.resolve(uri.fsPath);
  const baseName = path.basename(targetPath);

  // 設定ファイル自体が開かれている場合
  if (baseName === configFileName && existsAsFileOrOpenDoc(targetPath)) {
    const projectRoot = path.dirname(targetPath);
    return {
      configPath: targetPath,
      configUri: vscode.Uri.file(targetPath),
      projectRoot,
    };
  }

  let currentDir = path.dirname(targetPath);
  const wsFolder = vscode.workspace.getWorkspaceFolder(uri);

  if (wsFolder) {
    const wsRoot = path.resolve(wsFolder.uri.fsPath);
    while (true) {
      const candidate = path.join(currentDir, configFileName);
      if (existsAsFileOrOpenDoc(candidate)) {
        return {
          configPath: candidate,
          configUri: vscode.Uri.file(candidate),
          projectRoot: currentDir,
        };
      }
      if (currentDir === wsRoot) break;
      const parent = path.dirname(currentDir);
      if (parent === currentDir || !parent.startsWith(wsRoot)) break;
      currentDir = parent;
    }
    return undefined;
  }

  // ワークスペース外: 同一ディレクトリと親 1 階層のみ確認
  const parentDir = path.dirname(currentDir);
  const dirs = parentDir !== currentDir ? [currentDir, parentDir] : [currentDir];
  for (const dir of dirs) {
    const candidate = path.join(dir, configFileName);
    if (existsAsFileOrOpenDoc(candidate)) {
      return {
        configPath: candidate,
        configUri: vscode.Uri.file(candidate),
        projectRoot: dir,
      };
    }
  }

  return undefined;
}

/** プロジェクトルートからの `/` 区切り相対パスに変換する。 */
export function toProjectRelativePath(projectRoot: string, absPath: string): string {
  return path.relative(path.resolve(projectRoot), path.resolve(absPath)).split(path.sep).join("/");
}

/** `/` 区切り相対パスを絶対パスへ解決する。 */
export function fromProjectRelativePath(projectRoot: string, relPath: string): string {
  return path.resolve(projectRoot, ...relPath.split("/"));
}

/** 開いているテキストドキュメント（未保存バッファ含む）を優先して UTF-8 テキストを読む。 */
export function readTextPreferOpenDocument(absPath: string): string {
  const normalized = path.resolve(absPath);
  for (const doc of vscode.workspace.textDocuments) {
    if (doc.uri.scheme === "file" && path.resolve(doc.uri.fsPath) === normalized) {
      return doc.getText();
    }
  }
  return fs.readFileSync(normalized, "utf8");
}

/** ファイルの状態（ファイル・ディレクトリ・存在しない）を返す。 */
export function checkFileStatus(absPath: string): "file" | "dir" | "missing" {
  const normalized = path.resolve(absPath);
  for (const doc of vscode.workspace.textDocuments) {
    if (doc.uri.scheme === "file" && path.resolve(doc.uri.fsPath) === normalized) {
      return "file";
    }
  }
  try {
    const stat = fs.statSync(normalized);
    if (stat.isFile()) return "file";
    if (stat.isDirectory()) return "dir";
    return "missing";
  } catch {
    return "missing";
  }
}

/** プロジェクトルート配下にある開いている .cas ドキュメントを列挙する。 */
export function listOpenCasFilesUnderRoot(projectRoot: string): { relPath: string; text: string; uri: vscode.Uri }[] {
  const rootPrefix = path.resolve(projectRoot) + path.sep;
  const result: { relPath: string; text: string; uri: vscode.Uri }[] = [];
  for (const doc of vscode.workspace.textDocuments) {
    if (doc.uri.scheme !== "file") continue;
    const abs = path.resolve(doc.uri.fsPath);
    if (!abs.startsWith(rootPrefix)) continue;
    if (doc.languageId === "casl2x" || abs.toLowerCase().endsWith(".cas")) {
      result.push({
        relPath: toProjectRelativePath(projectRoot, abs),
        text: doc.getText(),
        uri: doc.uri,
      });
    }
  }
  return result;
}
