// エディタのプロジェクトの持ち主（docs/design/basic/frontend.md 3.3 節、3.4 節、3.10 節、3.11 節、detail/frontend.md 2.3 節、4.2 節）。
// プロジェクト（名前、ファイル、フォルダ、リンクの順、選んでいるファイル、保存していない変更があるか）と、
// アセンブルとリンクの結果を持ち、SimController と同じく版の番号と購読で React につなぐ（hooks/useEditor.ts）。
// 確認の窓（confirm）、知らせ（alert）、ダウンロード、ブラウザへの読み書きはブラウザに頼るので、
// コンストラクタで関数を受け取る（Node.js でテストできるようにするため）。
// - アセンブルとリンクは自動で行う。中身を書き換えたら少し間が空いてから、ほかの変更（ファイルの作成、名前の変更、削除、
//   リンクの順の変更、新規、開く）の後はすぐに、リンクの順のファイルをその順に Casl2x.build に渡す。
//   リンクしないファイルは、1 つずつ Casl2x.assemble に渡してエラーだけを使う。パスと中身が同じなら前の結果を使い回す。
// - プロジェクトは、ブラウザ（localStorage）に自動で書き込み、開いたときに戻す。

import { Casl2x, type Casl2xError, type Casl2xResult } from "#/core/index";
import { ancestorsOf, isInside, joinPath, movePath, normalizeFilePath, normalizeFolderPath, parentOf, treeOrder, uniquePath } from "#/editor/projectPath";
import { readProjectZip, writeProjectZip } from "#/editor/projectZip";

/** 「新規」のプロジェクトの名前。 */
export const UNTITLED_PROJECT_NAME = "untitled";

/** 「新規」のプロジェクトのファイル。新しいファイルの名前の元でもある。 */
export const UNTITLED_FILE_NAME = "untitled.cas";

/** 新しいフォルダの名前の元。 */
export const NEW_FOLDER_NAME = "folder";

/** 書き換えてからアセンブルし直すまでに待つ間（ms）。書き換えるたびに数え直す（docs/design/basic/frontend.md 3.4 節。仮置き）。 */
export const ASSEMBLE_DELAY_MS = 300;

/** ブラウザに残すときの localStorage の鍵（docs/design/basic/frontend.md 3.3 節。仮置き）。 */
export const EDITOR_STORAGE_KEY = "comet2x.project";

/** 確認の窓と知らせの文（docs/design/basic/frontend.md 3.3 節、3.10 節）。 */
export const MESSAGES = {
  discard: "保存していない変更があります。捨ててよいですか？",
  duplicate: "同じ名前のファイルかフォルダがあります",
  invalidMove: "その名前にはできません",
  replace: (path: string) => `${path} を置き換えますか？`,
  removeFile: (path: string) => `${path} を削除しますか？`,
  removeFolder: (path: string, files: number) => (files === 0 ? `${path} を削除しますか？` : `${path} と、中の ${files} 個のファイルを削除しますか？`),
  unreadableZip: (name: string) => `${name} を zip として読めませんでした。`,
  skipped: (n: number) => `.cas でない ${n} 個のファイルは読みませんでした。保存し直すと、zip に入りません。`,
};

/** ファイル 1 つ。 */
export type ProjectFile = { path: string; source: string };

/** ブラウザに残すもの。localStorage には JSON の文字列にして書く。 */
export type SavedProject = {
  name: string;
  files: ProjectFile[];
  folders: string[];
  link: string[];
  /** 選んでいるファイル。ファイルがなければ null。 */
  selected: string | null;
  dirty: boolean;
};

/** 画面が読むもの。 */
export interface EditorView {
  /** 状態が変わったら listener を呼ぶ。返す関数で購読をやめる。 */
  subscribe(listener: () => void): () => void;
  /** 状態が変わるたびに上がる版の番号。 */
  getVersion(): number;
  getProjectName(): string;
  /** ファイルのパス。ツリーの並び（フォルダを先に、名前の順）。 */
  getFiles(): readonly string[];
  /** フォルダのパス。ファイルを入れたフォルダも含む。並びは決めない。 */
  getFolders(): readonly string[];
  /** リンクの順。 */
  getLinkOrder(): readonly string[];
  /** 選んでいるファイルのパス。ファイルがなければ undefined。 */
  getSelected(): string | undefined;
  /** ファイルの中身。なければ ""。 */
  getSource(path: string): string;
  /** 保存していない（zip でダウンロードしていない）変更があるとき true。画面には出さず、「新規」「開く」の確認に使う。 */
  isDirty(): boolean;
  /**
   * 最後にリンクの順のファイルをアセンブルしてリンクした結果。書き換えた後、アセンブルし直すまでは前の結果のまま。
   * エラーがあれば image が null。
   */
  getBuild(): Casl2xResult;
  /** リンクしないファイルのアセンブルのエラーを、ツリーの並びでつないだもの。 */
  getUnlinkedErrors(): readonly Casl2xError[];
  /** 書き換えた後、まだアセンブルし直していないとき true。 */
  isBuildStale(): boolean;
}

/** 画面からの操作。 */
export interface EditorActions {
  /** 「新規」。保存していない変更があり、どれかのファイルが空でなければ、捨ててよいかを先に確かめる。 */
  newProject(): void;
  /** 「開く」。zip を読んで置き換える。読めなければ知らせて何も変えない。確かめるのは読んだ後。 */
  openProject(zipName: string, bytes: Uint8Array): void;
  /** 「保存」。zip にしてダウンロードさせ、保存していない変更をなくす。 */
  saveProject(): void;
  /** プロジェクトの名前を変える。前後の空白を落とし、空なら何もしない。保存していない変更の印は変えない。 */
  renameProject(name: string): void;
  /** ファイルを選ぶ。 */
  select(path: string): void;
  /** エディタで書き換えた中身。中身が変わったら、保存していない変更があることにする。 */
  setSource(path: string, source: string): void;
  /** 選んでいるファイルと同じフォルダに空のファイルを作り、リンクの順の最後に入れて選ぶ。作ったパスを返す。 */
  newFile(): string;
  /** 選んでいるファイルと同じフォルダに空のフォルダを作る。作ったパスを返す。 */
  newFolder(): string;
  /**
   * 選んだファイルを、選んでいるファイルと同じフォルダに加え、リンクの順の最後に入れる。最後に加えたファイルを選ぶ。
   * 同じパスがあれば、置き換えてよいかを確かめ、中身だけを置き換える。
   */
  addFiles(files: readonly { name: string; text: string }[]): void;
  /** ファイルかフォルダの名前を変える。to はプロジェクトの頭からのパス。使えない名前なら何もしない。 */
  rename(path: string, to: string): void;
  /** ファイルかフォルダを、確かめてから消す。リンクの順からも外す。 */
  remove(path: string): void;
  /** リンクの順で 1 つ上へ。 */
  moveUp(path: string): void;
  /** リンクの順で 1 つ下へ。 */
  moveDown(path: string): void;
  /** リンクの順から外す。 */
  unlink(path: string): void;
  /** リンクの順の最後に足す。 */
  link(path: string): void;
  /**
   * 今の結果のイメージを、プロジェクトの名前に .hex を付けた名前でダウンロードさせる（docs/design/basic/frontend.md 3.7 節）。
   * エラーがあるとき、書き換えた後まだアセンブルし直していないときは何もしない。保存していない変更の印は変えない。
   */
  downloadImage(): void;
}

export type EditorDeps = {
  /** 確かめる。OK なら true。 */
  confirm: (message: string) => boolean;
  /** 知らせる。 */
  alert: (message: string) => void;
  /** ファイルをダウンロードさせる。 */
  download: (fileName: string, data: string | Uint8Array) => void;
  /** ブラウザに残したもの（JSON の文字列）を読む。なければ、または読めなければ null。 */
  loadSaved: () => string | null;
  /** ブラウザに書き込む（JSON の文字列）。書き込めなくても何も知らせない。 */
  storeSaved: (text: string) => void;
};

/** 実行の画面に読み込むときと、イメージをダウンロードするときの名前（docs/design/basic/frontend.md 3.4 節）。 */
export function imageFileName(projectName: string): string {
  return `${projectName}.hex`;
}

export class EditorController implements EditorView, EditorActions {
  private readonly listeners = new Set<() => void>();
  private version = 0;
  private name = UNTITLED_PROJECT_NAME;
  /** パス → 中身。 */
  private files = new Map<string, string>();
  /** ファイルのパスのツリーの並び。ファイルが増えたり減ったりしたら undefined に戻す。 */
  private fileOrder: string[] | undefined;
  /** フォルダのパス。ファイルを入れたフォルダも必ず入れておく。 */
  private folders = new Set<string>();
  private linkOrder: string[] = [];
  private selected: string | undefined;
  private dirty = false;
  private build!: Casl2xResult;
  private unlinkedErrors: Casl2xError[] = [];
  /** リンクしないファイルの assemble の結果。中身が同じなら使い回す。 */
  private readonly assembleCache = new Map<string, { source: string; errors: Casl2xError[] }>();
  /** 書き換えた後のアセンブルを待つタイマー。待っていなければ undefined。 */
  private assembleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: EditorDeps) {
    const saved = parseSavedProject(deps.loadSaved());
    if (saved !== undefined) {
      this.load(saved);
      this.dirty = saved.dirty;
      if (saved.selected !== null && this.files.has(saved.selected)) this.selected = saved.selected;
    } else {
      this.loadUntitled();
    }
    this.rebuild();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getVersion = (): number => this.version;

  getProjectName(): string {
    return this.name;
  }

  getFiles(): readonly string[] {
    // ファイルが増えたり減ったりするまで、同じ配列を返す（画面が配列の同じさで変わりを見るため）
    this.fileOrder ??= treeOrder(this.files.keys());
    return this.fileOrder;
  }

  getFolders(): readonly string[] {
    return [...this.folders];
  }

  getLinkOrder(): readonly string[] {
    return this.linkOrder;
  }

  getSelected(): string | undefined {
    return this.selected;
  }

  getSource(path: string): string {
    return this.files.get(path) ?? "";
  }

  isDirty(): boolean {
    return this.dirty;
  }

  getBuild(): Casl2xResult {
    return this.build;
  }

  getUnlinkedErrors(): readonly Casl2xError[] {
    return this.unlinkedErrors;
  }

  isBuildStale(): boolean {
    return this.assembleTimer !== undefined;
  }

  // --- プロジェクト ---

  newProject(): void {
    if (!this.confirmDiscard()) return;
    this.loadUntitled();
    this.dirty = false;
    this.changed();
  }

  openProject(zipName: string, bytes: Uint8Array): void {
    let read: ReturnType<typeof readProjectZip>;
    try {
      read = readProjectZip(bytes);
    } catch {
      this.deps.alert(MESSAGES.unreadableZip(zipName));
      return;
    }
    if (!this.confirmDiscard()) return;
    this.load({ name: projectNameOf(zipName), ...read });
    this.dirty = false;
    this.changed();
    if (read.skipped > 0) this.deps.alert(MESSAGES.skipped(read.skipped));
  }

  saveProject(): void {
    const files = this.getFiles().map((path) => ({ path, source: this.getSource(path) }));
    this.deps.download(`${this.name}.zip`, writeProjectZip({ files, folders: [...this.folders], link: this.linkOrder }));
    if (this.dirty) {
      this.dirty = false;
      this.persist();
      this.notify();
    }
  }

  renameProject(name: string): void {
    const trimmed = name.trim();
    if (trimmed === "" || trimmed === this.name) return;
    this.name = trimmed;
    this.persist();
    this.notify();
  }

  // --- ファイルとフォルダ ---

  select(path: string): void {
    if (!this.files.has(path) || path === this.selected) return;
    this.selected = path;
    this.persist();
    this.notify();
  }

  setSource(path: string, source: string): void {
    if (!this.files.has(path) || this.files.get(path) === source) return;
    this.files.set(path, source);
    this.dirty = true;
    this.cancelAssemble();
    this.assembleTimer = setTimeout(() => {
      this.assembleTimer = undefined;
      this.rebuild();
      this.persist();
      this.notify();
    }, ASSEMBLE_DELAY_MS);
    this.notify();
  }

  newFile(): string {
    const dot = UNTITLED_FILE_NAME.lastIndexOf(".");
    const path = uniquePath(this.currentFolder(), UNTITLED_FILE_NAME.slice(0, dot), UNTITLED_FILE_NAME.slice(dot), (p) => this.exists(p));
    this.addFile(path, "");
    this.linkOrder = [...this.linkOrder, path];
    this.selected = path;
    this.modified();
    return path;
  }

  newFolder(): string {
    const path = uniquePath(this.currentFolder(), NEW_FOLDER_NAME, "", (p) => this.exists(p));
    this.addFolder(path);
    this.dirty = true;
    this.persist();
    this.notify();
    return path;
  }

  addFiles(files: readonly { name: string; text: string }[]): void {
    const folder = this.currentFolder();
    let last: string | undefined;
    let changed = false;
    for (const f of files) {
      const path = normalizeFilePath(joinPath(folder, f.name));
      if (path === undefined) continue;
      if (this.files.has(path)) {
        if (!this.deps.confirm(MESSAGES.replace(path))) continue;
        this.files.set(path, f.text);
      } else if (this.folders.has(path) || this.blockedByFile(path)) {
        this.deps.alert(MESSAGES.duplicate);
        continue;
      } else {
        this.addFile(path, f.text);
        this.linkOrder = [...this.linkOrder, path];
      }
      last = path;
      changed = true;
    }
    if (!changed) return;
    if (last !== undefined) this.selected = last;
    this.modified();
  }

  rename(path: string, to: string): void {
    if (this.files.has(path)) {
      this.renameFile(path, to);
    } else if (this.folders.has(path)) {
      this.renameFolder(path, to);
    }
  }

  remove(path: string): void {
    if (this.files.has(path)) {
      if (!this.deps.confirm(MESSAGES.removeFile(path))) return;
      this.removePaths([path], []);
    } else if (this.folders.has(path)) {
      const files = [...this.files.keys()].filter((p) => isInside(p, path));
      if (!this.deps.confirm(MESSAGES.removeFolder(path, files.length))) return;
      const folders = [...this.folders].filter((f) => f === path || isInside(f, path));
      this.removePaths(files, folders);
    }
  }

  // --- リンクの順 ---

  moveUp(path: string): void {
    const i = this.linkOrder.indexOf(path);
    if (i <= 0) return;
    this.swapLink(i - 1, i);
  }

  moveDown(path: string): void {
    const i = this.linkOrder.indexOf(path);
    if (i < 0 || i >= this.linkOrder.length - 1) return;
    this.swapLink(i, i + 1);
  }

  unlink(path: string): void {
    if (!this.linkOrder.includes(path)) return;
    this.linkOrder = this.linkOrder.filter((p) => p !== path);
    this.modified();
  }

  link(path: string): void {
    if (!this.files.has(path) || this.linkOrder.includes(path)) return;
    this.linkOrder = [...this.linkOrder, path];
    this.modified();
  }

  downloadImage(): void {
    const image = this.build.image;
    if (image === null || this.isBuildStale()) return;
    this.deps.download(imageFileName(this.name), image);
  }

  /** 待っているアセンブルをやめる。画面を閉じるとき（App のアンマウント）に呼ぶ。 */
  dispose(): void {
    this.cancelAssemble();
  }

  // --- 中の手続き ---

  private renameFile(path: string, to: string): void {
    const target = normalizeFilePath(to);
    if (target === undefined || target === path) return;
    if (this.exists(target)) {
      this.deps.alert(MESSAGES.duplicate);
      return;
    }
    if (this.blockedByFile(target)) {
      this.deps.alert(MESSAGES.invalidMove);
      return;
    }
    const source = this.files.get(path) ?? "";
    this.files.delete(path);
    this.fileOrder = undefined;
    this.addFile(target, source);
    this.linkOrder = this.linkOrder.map((p) => (p === path ? target : p));
    if (this.selected === path) this.selected = target;
    this.modified();
  }

  private renameFolder(path: string, to: string): void {
    const target = normalizeFolderPath(to);
    if (target === undefined || target === path) return;
    if (isInside(target, path)) {
      this.deps.alert(MESSAGES.invalidMove);
      return;
    }
    if (this.exists(target)) {
      this.deps.alert(MESSAGES.duplicate);
      return;
    }
    if (this.blockedByFile(target)) {
      this.deps.alert(MESSAGES.invalidMove);
      return;
    }
    const move = (p: string) => movePath(p, path, target);
    this.files = new Map([...this.files].map(([p, s]) => [move(p), s]));
    this.fileOrder = undefined;
    const folders = [...this.folders].map(move);
    this.folders = new Set(folders);
    for (const a of ancestorsOf(target)) this.folders.add(a);
    this.linkOrder = this.linkOrder.map(move);
    if (this.selected !== undefined) this.selected = move(this.selected);
    this.modified();
  }

  /** ファイルとフォルダを消す。選んでいるファイルを消したら、ツリーの並びでその次、なければ前のファイルを選ぶ。 */
  private removePaths(files: readonly string[], folders: readonly string[]): void {
    const before = this.getFiles();
    for (const p of files) this.files.delete(p);
    this.fileOrder = undefined;
    for (const f of folders) this.folders.delete(f);
    this.linkOrder = this.linkOrder.filter((p) => this.files.has(p));
    if (this.selected !== undefined && !this.files.has(this.selected)) {
      const i = before.indexOf(this.selected);
      const next = before.slice(i + 1).find((p) => this.files.has(p));
      const prev = before
        .slice(0, i)
        .reverse()
        .find((p) => this.files.has(p));
      this.selected = next ?? prev;
    }
    this.modified();
  }

  private swapLink(i: number, j: number): void {
    const order = [...this.linkOrder];
    const a = order[i];
    const b = order[j];
    if (a === undefined || b === undefined) return;
    order[i] = b;
    order[j] = a;
    this.linkOrder = order;
    this.modified();
  }

  /** 選んでいるファイルのフォルダ。ファイルがなければ頭。 */
  private currentFolder(): string {
    return this.selected === undefined ? "" : parentOf(this.selected);
  }

  /** そのパスのファイルかフォルダがあるか。 */
  private exists(path: string): boolean {
    return this.files.has(path) || this.folders.has(path);
  }

  /** パスの途中のフォルダに、同じ名前のファイルがあるか。 */
  private blockedByFile(path: string): boolean {
    return ancestorsOf(path).some((a) => this.files.has(a));
  }

  private addFile(path: string, source: string): void {
    if (!this.files.has(path)) this.fileOrder = undefined;
    this.files.set(path, source);
    for (const a of ancestorsOf(path)) this.folders.add(a);
  }

  private addFolder(path: string): void {
    this.folders.add(path);
    for (const a of ancestorsOf(path)) this.folders.add(a);
  }

  /** プロジェクトの中身を置き換える。保存していない変更の印は呼ぶ側が決める。 */
  private load(p: { name: string; files: readonly ProjectFile[]; folders: readonly string[]; link: readonly string[] }): void {
    this.name = p.name;
    this.files = new Map();
    this.fileOrder = undefined;
    this.folders = new Set();
    for (const f of p.files) this.addFile(f.path, f.source);
    for (const f of p.folders) this.addFolder(f);
    this.linkOrder = p.link.filter((path, i) => this.files.has(path) && p.link.indexOf(path) === i);
    this.selected = this.linkOrder[0] ?? this.getFiles()[0];
    this.assembleCache.clear();
  }

  private loadUntitled(): void {
    this.load({ name: UNTITLED_PROJECT_NAME, files: [{ path: UNTITLED_FILE_NAME, source: "" }], folders: [], link: [UNTITLED_FILE_NAME] });
  }

  /** 保存していない変更があり、どれかのファイルが空でなければ確かめる。続けてよければ true。 */
  private confirmDiscard(): boolean {
    const empty = [...this.files.values()].every((s) => s === "");
    return !this.dirty || empty || this.deps.confirm(MESSAGES.discard);
  }

  /** プロジェクトの中身を変えたとき。保存していない変更を付け、すぐにアセンブルし直して書き込む。 */
  private modified(): void {
    this.dirty = true;
    this.changed();
  }

  /** すぐにアセンブルし直し、書き込んで知らせる。 */
  private changed(): void {
    this.cancelAssemble();
    this.rebuild();
    this.persist();
    this.notify();
  }

  private rebuild(): void {
    this.build = this.assemble();
    const linked = new Set(this.linkOrder);
    const errors: Casl2xError[] = [];
    for (const path of this.getFiles()) {
      if (linked.has(path)) continue;
      const source = this.getSource(path);
      let cached = this.assembleCache.get(path);
      if (cached === undefined || cached.source !== source) {
        cached = { source, errors: Casl2x.assemble({ name: path, text: source }).errors };
        this.assembleCache.set(path, cached);
      }
      errors.push(...cached.errors);
    }
    for (const path of this.assembleCache.keys()) {
      if (!this.files.has(path) || linked.has(path)) this.assembleCache.delete(path);
    }
    this.unlinkedErrors = errors;
  }

  /** リンクの順のファイルを、その順にアセンブルしてリンクする。 */
  private assemble(): Casl2xResult {
    return Casl2x.build(this.linkOrder.map((path) => ({ name: path, text: this.getSource(path) })));
  }

  /** 今のプロジェクトをブラウザに書き込む。 */
  private persist(): void {
    const saved: SavedProject = {
      name: this.name,
      files: this.getFiles().map((path) => ({ path, source: this.getSource(path) })),
      folders: [...this.folders],
      link: this.linkOrder,
      selected: this.selected ?? null,
      dirty: this.dirty,
    };
    this.deps.storeSaved(JSON.stringify(saved));
  }

  private cancelAssemble(): void {
    if (this.assembleTimer !== undefined) {
      clearTimeout(this.assembleTimer);
      this.assembleTimer = undefined;
    }
  }

  private notify(): void {
    this.version++;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** zip のファイル名から .zip を落としたもの（docs/design/basic/frontend.md 3.3 節）。 */
export function projectNameOf(zipName: string): string {
  return zipName.toLowerCase().endsWith(".zip") ? zipName.slice(0, -4) : zipName;
}

/** ブラウザに残した文字列を読む。null、JSON でない、形が違うときは undefined（無いものとして扱う）。 */
export function parseSavedProject(text: string | null): SavedProject | undefined {
  if (text === null) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const { name, files, folders, link, selected, dirty } = value as Record<string, unknown>;
  const isStrings = (a: unknown): a is string[] => Array.isArray(a) && a.every((x) => typeof x === "string");
  const isFiles = (a: unknown): a is ProjectFile[] =>
    Array.isArray(a) &&
    a.every((f) => typeof f === "object" && f !== null && typeof (f as ProjectFile).path === "string" && typeof (f as ProjectFile).source === "string");
  if (typeof name !== "string" || !isFiles(files) || !isStrings(folders) || !isStrings(link)) return undefined;
  if ((selected !== null && typeof selected !== "string") || typeof dirty !== "boolean") return undefined;
  return { name, files, folders, link, selected, dirty };
}

/** ブラウザの localStorage から読む。使えなければ null。 */
export function loadSavedInBrowser(): string | null {
  try {
    return localStorage.getItem(EDITOR_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** ブラウザの localStorage に書く。使えないとき、書き込めないとき（容量を超えたときなど）は何もしない。 */
export function storeSavedInBrowser(text: string): void {
  try {
    localStorage.setItem(EDITOR_STORAGE_KEY, text);
  } catch {
    // 何も知らせずに続ける（docs/design/basic/frontend.md 3.3 節。仮置き）
  }
}

/** ブラウザで使う確認の窓。 */
export function confirmInBrowser(message: string): boolean {
  return confirm(message);
}

/** ブラウザで使う知らせ。 */
export function alertInBrowser(message: string): void {
  alert(message);
}

/** ブラウザでファイルをダウンロードさせる。文字列はテキスト、バイト列は zip として落とす。 */
export function downloadInBrowser(fileName: string, data: string | Uint8Array): void {
  const blob = typeof data === "string" ? new Blob([data], { type: "text/plain" }) : new Blob([data as BlobPart], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  // すぐに消すとダウンロードが始まらないブラウザがあるので、少し待ってから消す
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
