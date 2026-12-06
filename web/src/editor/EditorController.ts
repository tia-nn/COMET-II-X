// エディタのソースの持ち主（docs/design/basic/frontend.md 3.3 節、detail/frontend.md 2.3 節）。
// ソースの中身、ファイルの名前、保存していない変更があるかを持ち、SimController と同じく
// 版の番号と購読で React につなぐ（hooks/useEditor.ts）。
// 確認の窓（confirm）とダウンロードはブラウザに頼るので、コンストラクタで関数を受け取る（Node.js でテストできるようにするため）。
// アセンブルは自動で行う（5.4 節）。開いたとき、「新規」「開く」の後はすぐに、書き換えたら少し間が空いてから
// 今のソースを Casl2x.build でアセンブルし直し、結果を持つ。前に成功した結果は残さない。
// 名前、中身、保存していない変更があるかは、ブラウザ（localStorage）に自動で書き込み、開いたときに戻す（5.3 節）。
// 読み書きの関数もコンストラクタで受け取る。

import { Casl2x, type Casl2xResult } from "#/core/index";
import { hexFileName } from "#/editor/sourceMarks";

/** 「新規」のあとのファイルの名前。開いたときも、この名前の空のソースから始める。 */
export const UNTITLED_FILE_NAME = "untitled.cas";

/** 書き換えてからアセンブルし直すまでに待つ間（ms）。書き換えるたびに数え直す（docs/design/basic/frontend.md 3.4 節。仮置き）。 */
export const ASSEMBLE_DELAY_MS = 300;

/** ブラウザに残すときの localStorage の鍵（docs/design/basic/frontend.md 3.3 節。仮置き）。 */
export const EDITOR_STORAGE_KEY = "comet2x.editor";

/** ブラウザに残すもの。localStorage には JSON の文字列にして書く。 */
export type SavedSource = {
  fileName: string;
  source: string;
  dirty: boolean;
};

/** 画面が読むもの。 */
export interface EditorView {
  /** 状態が変わったら listener を呼ぶ。返す関数で購読をやめる。 */
  subscribe(listener: () => void): () => void;
  /** 状態が変わるたびに上がる版の番号。 */
  getVersion(): number;
  getFileName(): string;
  getSource(): string;
  /** 保存していない（ダウンロードしていない）変更があるとき true。画面には出さず、「新規」「開く」の確認に使う。 */
  isDirty(): boolean;
  /**
   * 最後にアセンブルした結果。書き換えた後、アセンブルし直すまでは前の結果のまま。
   * エラーがあれば image が null。
   */
  getBuild(): Casl2xResult;
  /** 書き換えた後、まだアセンブルし直していないとき true。 */
  isBuildStale(): boolean;
}

/** 画面からの操作。 */
export interface EditorActions {
  /** 空のソースにして、名前を untitled.cas にする。保存していない変更があり、中身が空でなければ、捨ててよいかを先に確かめる。 */
  newFile(): void;
  /** 読み込んだファイルの中身で置き換える。保存していない変更があり、中身が空でなければ、捨ててよいかを先に確かめる。 */
  open(fileName: string, source: string): void;
  /** 今の名前でソースをダウンロードさせ、保存していない変更をなくす。 */
  save(): void;
  /** エディタで書き換えたソース。中身が変わったら、保存していない変更があることにする。 */
  setSource(source: string): void;
  /**
   * 今の結果のイメージを、ソースの名前の拡張子を .hex にした名前でダウンロードさせる（docs/design/basic/frontend.md 3.7 節）。
   * エラーがあるとき、書き換えた後まだアセンブルし直していないときは何もしない。保存していない変更の印は変えない。
   */
  downloadImage(): void;
  /**
   * ファイルの名前を変える（docs/design/basic/frontend.md 3.3 節）。前後の空白を落とし、拡張子がなければ .cas を足す。
   * 空なら何もしない。変えたら今のソースをすぐにアセンブルし直す。保存していない変更の印は変えない。
   */
  rename(fileName: string): void;
}

export type EditorDeps = {
  /** 保存していない変更を捨ててよいかを聞く。捨ててよければ true。 */
  confirmDiscard: () => boolean;
  /** ファイルをダウンロードさせる。 */
  download: (fileName: string, text: string) => void;
  /** ブラウザに残したもの（JSON の文字列）を読む。なければ、または読めなければ null。 */
  loadSaved: () => string | null;
  /** ブラウザに書き込む（JSON の文字列）。書き込めなくても何も知らせない。 */
  storeSaved: (text: string) => void;
};

export class EditorController implements EditorView, EditorActions {
  private readonly listeners = new Set<() => void>();
  private version = 0;
  private fileName = UNTITLED_FILE_NAME;
  private source = "";
  private dirty = false;
  private build: Casl2xResult;
  /** 書き換えた後のアセンブルを待つタイマー。待っていなければ undefined。 */
  private assembleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: EditorDeps) {
    const saved = parseSavedSource(deps.loadSaved());
    if (saved !== undefined) {
      this.fileName = saved.fileName;
      this.source = saved.source;
      this.dirty = saved.dirty;
    }
    this.build = this.assemble();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getVersion = (): number => this.version;

  getFileName(): string {
    return this.fileName;
  }

  getSource(): string {
    return this.source;
  }

  isDirty(): boolean {
    return this.dirty;
  }

  getBuild(): Casl2xResult {
    return this.build;
  }

  isBuildStale(): boolean {
    return this.assembleTimer !== undefined;
  }

  newFile(): void {
    this.replace(UNTITLED_FILE_NAME, "");
  }

  open(fileName: string, source: string): void {
    this.replace(fileName, source);
  }

  save(): void {
    this.deps.download(this.fileName, this.source);
    if (this.dirty) {
      this.dirty = false;
      this.persist();
      this.notify();
    }
  }

  downloadImage(): void {
    const image = this.build.image;
    if (image === null || this.isBuildStale()) return;
    this.deps.download(hexFileName(this.fileName), image);
  }

  rename(fileName: string): void {
    const name = normalizeFileName(fileName);
    if (name === undefined || name === this.fileName) return;
    this.fileName = name;
    this.cancelAssemble();
    this.build = this.assemble();
    this.persist();
    this.notify();
  }

  setSource(source: string): void {
    if (source === this.source) return;
    this.source = source;
    this.dirty = true;
    this.cancelAssemble();
    this.assembleTimer = setTimeout(() => {
      this.assembleTimer = undefined;
      this.build = this.assemble();
      this.persist();
      this.notify();
    }, ASSEMBLE_DELAY_MS);
    this.notify();
  }

  /** 待っているアセンブルをやめる。画面を閉じるとき（App のアンマウント）に呼ぶ。 */
  dispose(): void {
    this.cancelAssemble();
  }

  /** 保存していない変更があり、中身が空でなければ確かめてから、名前と中身を置き換える。 */
  private replace(fileName: string, source: string): void {
    if (this.dirty && this.source !== "" && !this.deps.confirmDiscard()) return;
    this.fileName = fileName;
    this.source = source;
    this.dirty = false;
    this.cancelAssemble();
    this.build = this.assemble();
    this.persist();
    this.notify();
  }

  /** 今の名前、中身、保存していない変更があるかをブラウザに書き込む。 */
  private persist(): void {
    const saved: SavedSource = { fileName: this.fileName, source: this.source, dirty: this.dirty };
    this.deps.storeSaved(JSON.stringify(saved));
  }

  /** 今の名前と中身でアセンブルする。 */
  private assemble(): Casl2xResult {
    return Casl2x.build([{ name: this.fileName, text: this.source }]);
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

/**
 * 入力されたファイルの名前を直す。前後の空白を落とし、拡張子がなければ（2 文字目より後に . がなければ）.cas を足す。
 * 空なら undefined。
 */
export function normalizeFileName(input: string): string | undefined {
  const name = input.trim();
  if (name === "") return undefined;
  return name.lastIndexOf(".") > 0 ? name : `${name}.cas`;
}

/** ブラウザに残した文字列を読む。null、JSON でない、形が違うときは undefined（無いものとして扱う）。 */
export function parseSavedSource(text: string | null): SavedSource | undefined {
  if (text === null) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const { fileName, source, dirty } = value as Record<string, unknown>;
  if (typeof fileName !== "string" || typeof source !== "string" || typeof dirty !== "boolean") return undefined;
  return { fileName, source, dirty };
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
export function confirmDiscardInBrowser(): boolean {
  return confirm("保存していない変更があります。捨ててよいですか？");
}

/** ブラウザでテキストをダウンロードさせる。 */
export function downloadInBrowser(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  // すぐに消すとダウンロードが始まらないブラウザがあるので、少し待ってから消す
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
