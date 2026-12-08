// 診断（DiagnosticCollection）と解析スナップショットの一元管理。

import * as path from "node:path";
import * as vscode from "vscode";
import type { DiagnosticItem } from "#/analysis/diagnostics";
import { type AnalysisSnapshot, buildProjectSnapshot, buildSingleFileSnapshot } from "#/analysis/workspaceIndex";
import {
  checkFileStatus,
  findProjectConfig,
  fromProjectRelativePath,
  type LocatedProjectConfig,
  listOpenCasFilesUnderRoot,
  readTextPreferOpenDocument,
  toProjectRelativePath,
} from "#/vscode/projectResolver";

interface ProjectCacheEntry {
  readonly located: LocatedProjectConfig;
  readonly snapshot: AnalysisSnapshot;
  readonly managedUris: ReadonlySet<string>;
}

interface SingleCacheEntry {
  readonly version: number;
  readonly snapshot: AnalysisSnapshot;
}

export interface SnapshotContext {
  readonly snapshot: AnalysisSnapshot;
  /** snapshot.documents のキーとなっているファイル名（プロジェクトモードでは相対パス、単一ファイルでは fsPath 等）。 */
  readonly fileKey: string;
  /** snapshot 内のキーから実ファイル URI へ解決する関数。 */
  readonly resolveUri: (fileKey: string) => vscode.Uri;
}

function getConfig(): { enabled: boolean; debounceMs: number; configFile: string } {
  const cfg = vscode.workspace.getConfiguration("casl2x");
  const enabled = cfg.get<boolean>("diagnostics.enabled", true);
  const rawDebounce = cfg.get<number>("diagnostics.debounceMs", 300);
  const debounceMs = typeof rawDebounce === "number" && rawDebounce >= 0 ? rawDebounce : 300;
  const rawConfigFile = cfg.get<string>("project.configFile", "project.json");
  const configFile = typeof rawConfigFile === "string" && rawConfigFile.trim() !== "" ? rawConfigFile.trim() : "project.json";
  return { enabled, debounceMs, configFile };
}

function toVscodeDiagnostic(item: DiagnosticItem): vscode.Diagnostic {
  const range = new vscode.Range(item.line, item.startCol, item.line, item.endCol);
  const diag = new vscode.Diagnostic(range, item.message, vscode.DiagnosticSeverity.Error);
  diag.source = item.source;
  return diag;
}

function isCasDocument(doc: vscode.TextDocument): boolean {
  return doc.languageId === "casl2x" || doc.fileName.toLowerCase().endsWith(".cas");
}

function isRelevantDocument(doc: vscode.TextDocument, configFile: string): boolean {
  if (isCasDocument(doc)) return true;
  if (doc.uri.scheme === "file" && path.basename(doc.fileName) === configFile) return true;
  return false;
}

/** リアルタイム診断と最新のスナップショットキャッシュを管理する。 */
export class DiagnosticService implements vscode.Disposable {
  private readonly collection: vscode.DiagnosticCollection;
  private readonly projectCache = new Map<string, ProjectCacheEntry>();
  private readonly singleCache = new Map<string, SingleCacheEntry>();
  private readonly debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly disposables: vscode.Disposable[] = [];
  private watcher: vscode.FileSystemWatcher | undefined;
  private currentConfigFile = "";

  constructor() {
    this.collection = vscode.languages.createDiagnosticCollection("casl2x");
    this.disposables.push(this.collection);

    this.setupWatcher();

    this.disposables.push(
      vscode.workspace.onDidOpenTextDocument((doc) => {
        const { configFile } = getConfig();
        if (isRelevantDocument(doc, configFile)) {
          this.refreshImmediate(doc.uri);
        }
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        const { configFile } = getConfig();
        if (isRelevantDocument(event.document, configFile)) {
          this.scheduleRefresh(event.document.uri);
        }
      }),
      vscode.workspace.onDidSaveTextDocument((doc) => {
        const { configFile } = getConfig();
        if (isRelevantDocument(doc, configFile)) {
          this.cancelDebounce(doc.uri);
          this.refreshImmediate(doc.uri);
        }
      }),
      vscode.workspace.onDidCloseTextDocument((doc) => {
        const { configFile } = getConfig();
        if (!isRelevantDocument(doc, configFile)) return;
        const located = findProjectConfig(doc.uri, configFile);
        if (located) {
          // プロジェクトに属する場合、閉じたことで未保存変更が破棄された可能性があるため再解析
          this.refreshImmediate(located.configUri);
        } else if (isCasDocument(doc)) {
          // 単一ファイルモードなら閉じたときに診断とキャッシュを整理
          const key = doc.uri.toString();
          this.singleCache.delete(key);
          this.collection.delete(doc.uri);
        }
      }),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration("casl2x")) {
          this.handleConfigChange();
        }
      }),
    );
  }

  /** 初回アクティブ化時にすでに開いているドキュメントを解析する。 */
  public initialize(): void {
    const { configFile } = getConfig();
    const seenProjects = new Set<string>();
    for (const doc of vscode.workspace.textDocuments) {
      if (!isRelevantDocument(doc, configFile)) continue;
      const located = findProjectConfig(doc.uri, configFile);
      if (located) {
        if (!seenProjects.has(located.configPath)) {
          seenProjects.add(located.configPath);
          this.refreshProject(located);
        }
      } else {
        this.refreshImmediate(doc.uri);
      }
    }
  }

  private setupWatcher(): void {
    if (this.watcher) {
      this.watcher.dispose();
    }
    const { configFile } = getConfig();
    this.currentConfigFile = configFile;
    this.watcher = vscode.workspace.createFileSystemWatcher("**/*");
    const onFsEvent = (uri: vscode.Uri): void => {
      const lower = uri.fsPath.toLowerCase();
      const base = path.basename(uri.fsPath);
      if (!lower.endsWith(".cas") && base !== this.currentConfigFile) return;

      if (base === this.currentConfigFile) {
        this.refreshAllOpen();
        return;
      }
      const located = findProjectConfig(uri, this.currentConfigFile);
      if (located) {
        this.refreshProject(located);
      } else {
        // 削除等でリンク中ファイルの影響を受ける全プロジェクトを再検証
        this.refreshAllProjects();
      }
    };
    this.watcher.onDidCreate(onFsEvent);
    this.watcher.onDidDelete(onFsEvent);
    this.watcher.onDidChange((uri) => {
      // 開いているエディタで編集中でない外部変更のみ即時反映
      const key = uri.toString();
      const isOpen = vscode.workspace.textDocuments.some((d) => d.uri.toString() === key);
      if (!isOpen) onFsEvent(uri);
    });
  }

  private handleConfigChange(): void {
    const { enabled, configFile } = getConfig();
    if (configFile !== this.currentConfigFile) {
      this.setupWatcher();
    }
    if (!enabled) {
      this.collection.clear();
    }
    this.refreshAllOpen();
  }

  private refreshAllProjects(): void {
    for (const entry of this.projectCache.values()) {
      this.refreshProject(entry.located);
    }
  }

  private refreshAllOpen(): void {
    // キャッシュをリセットして全開ドキュメントを再評価
    this.collection.clear();
    this.projectCache.clear();
    this.singleCache.clear();
    this.initialize();
  }

  private scheduleRefresh(uri: vscode.Uri): void {
    const { debounceMs, configFile } = getConfig();
    const located = findProjectConfig(uri, configFile);
    const timerKey = located ? `proj:${located.configPath}` : `single:${uri.toString()}`;

    const existing = this.debounceTimers.get(timerKey);
    if (existing !== undefined) {
      clearTimeout(existing);
    }

    const timer = setTimeout(() => {
      this.debounceTimers.delete(timerKey);
      this.refreshImmediate(uri);
    }, debounceMs);
    this.debounceTimers.set(timerKey, timer);
  }

  private cancelDebounce(uri: vscode.Uri): void {
    const { configFile } = getConfig();
    const located = findProjectConfig(uri, configFile);
    const keys = [`single:${uri.toString()}`, ...(located ? [`proj:${located.configPath}`] : [])];
    for (const k of keys) {
      const existing = this.debounceTimers.get(k);
      if (existing !== undefined) {
        clearTimeout(existing);
        this.debounceTimers.delete(k);
      }
    }
  }

  private refreshImmediate(uri: vscode.Uri): void {
    const { configFile } = getConfig();
    const located = findProjectConfig(uri, configFile);
    if (located) {
      this.refreshProject(located);
      return;
    }

    const doc = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
    if (!doc || !isCasDocument(doc)) return;
    this.refreshSingleDocument(doc);
  }

  private refreshProject(located: LocatedProjectConfig): ProjectCacheEntry {
    const prevEntry = this.projectCache.get(located.configPath);
    let configText = "";
    try {
      configText = readTextPreferOpenDocument(located.configPath);
    } catch {
      configText = "";
    }

    const openCas = listOpenCasFilesUnderRoot(located.projectRoot);
    const snapshot = buildProjectSnapshot({
      configText,
      checkFile: (relPath) => checkFileStatus(fromProjectRelativePath(located.projectRoot, relPath)),
      readFile: (relPath) => readTextPreferOpenDocument(fromProjectRelativePath(located.projectRoot, relPath)),
      unlinkedOpenFiles: openCas.map((f) => ({ name: f.relPath, text: f.text })),
    });

    const newManagedUris = new Set<string>([located.configUri.toString()]);
    for (const relPath of snapshot.linkFiles) {
      newManagedUris.add(vscode.Uri.file(fromProjectRelativePath(located.projectRoot, relPath)).toString());
    }
    for (const f of openCas) {
      newManagedUris.add(f.uri.toString());
      this.singleCache.delete(f.uri.toString());
    }
    for (const fileKey of snapshot.diagnosticsByFile.keys()) {
      if (fileKey === "") continue;
      newManagedUris.add(vscode.Uri.file(fromProjectRelativePath(located.projectRoot, fileKey)).toString());
    }

    // 以前このプロジェクトで管理していたが対象から外れた URI の診断をクリア
    if (prevEntry) {
      for (const oldUriStr of prevEntry.managedUris) {
        if (!newManagedUris.has(oldUriStr)) {
          this.collection.delete(vscode.Uri.parse(oldUriStr));
        }
      }
    }

    const { enabled } = getConfig();
    if (enabled) {
      for (const uriStr of newManagedUris) {
        const uri = vscode.Uri.parse(uriStr);
        if (path.resolve(uri.fsPath) === path.resolve(located.configPath)) {
          const cfgDiags = (snapshot.diagnosticsByFile.get("") ?? []).map(toVscodeDiagnostic);
          this.collection.set(uri, cfgDiags);
        } else {
          const rel = toProjectRelativePath(located.projectRoot, uri.fsPath);
          const fileDiags = (snapshot.diagnosticsByFile.get(rel) ?? []).map(toVscodeDiagnostic);
          this.collection.set(uri, fileDiags);
        }
      }
    }

    const entry: ProjectCacheEntry = { located, snapshot, managedUris: newManagedUris };
    this.projectCache.set(located.configPath, entry);
    return entry;
  }

  private refreshSingleDocument(doc: vscode.TextDocument): AnalysisSnapshot {
    const fileKey = doc.uri.toString();
    const snapshot = buildSingleFileSnapshot({ name: fileKey, text: doc.getText() });
    this.singleCache.set(fileKey, { version: doc.version, snapshot });

    const { enabled } = getConfig();
    if (enabled) {
      const diags = (snapshot.diagnosticsByFile.get(fileKey) ?? []).map(toVscodeDiagnostic);
      this.collection.set(doc.uri, diags);
    }
    return snapshot;
  }

  /**
   * 言語機能プロバイダ向けに、指定ドキュメントに対応する最新の SnapshotContext を返す。
   * 編集中（デバウンス待ち中）でも最新テキストを反映した解析結果を返すため、必要なら即時再構築する。
   */
  public getSnapshotContext(doc: vscode.TextDocument): SnapshotContext | undefined {
    if (!isCasDocument(doc)) return undefined;
    const { configFile } = getConfig();
    const located = findProjectConfig(doc.uri, configFile);

    if (located) {
      const entry = this.refreshProject(located);
      const fileKey = toProjectRelativePath(located.projectRoot, doc.uri.fsPath);
      return {
        snapshot: entry.snapshot,
        fileKey,
        resolveUri: (k: string) => (k === "" ? located.configUri : vscode.Uri.file(fromProjectRelativePath(located.projectRoot, k))),
      };
    }

    const key = doc.uri.toString();
    const cached = this.singleCache.get(key);
    const snapshot = cached && cached.version === doc.version ? cached.snapshot : this.refreshSingleDocument(doc);
    return {
      snapshot,
      fileKey: key,
      resolveUri: (k: string) => (k === key ? doc.uri : vscode.Uri.parse(k)),
    };
  }

  public dispose(): void {
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
    this.watcher?.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
