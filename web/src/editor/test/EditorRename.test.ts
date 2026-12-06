// EditorController.rename と normalizeFileName（docs/design/basic/frontend.md 3.2 節、3.3 節）。
// 前後の空白を落とし、拡張子がなければ .cas を足す。空なら何もしない。変えたらすぐにアセンブルし直す。
// 保存していない変更の印は変えず、確認の窓も出さない。アセンブラは本物の Casl2x、タイマーは作り物。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS, EditorController, normalizeFileName } from "#/editor/EditorController";

const VALID = ["MAIN    START BEGIN", "        DS    16", "BEGIN   LAD   GR1,1", "        END", ""].join("\n");
const VALID2 = ["MAIN    START BEGIN", "        DS    16", "BEGIN   LAD   GR3,3", "        END", ""].join("\n");
const INVALID = ["MAIN    START BEGIN", "        DS    16", "BEGIN   NOSUCH GR1,1", "        END", ""].join("\n");

function make() {
  const confirmDiscard = vi.fn(() => true);
  const download = vi.fn<(fileName: string, text: string) => void>();
  const editor = new EditorController({ confirmDiscard, download, loadSaved: () => null, storeSaved: () => {} });
  const listener = vi.fn();
  editor.subscribe(listener);
  return { editor, confirmDiscard, download, listener };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("normalizeFileName", () => {
  it("拡張子があればそのまま", () => {
    expect(normalizeFileName("main.cas")).toBe("main.cas");
    expect(normalizeFileName("main.txt")).toBe("main.txt");
    expect(normalizeFileName("a.b.c")).toBe("a.b.c");
  });

  it("拡張子がなければ .cas を足す", () => {
    expect(normalizeFileName("main")).toBe("main.cas");
  });

  it("先頭の . だけでは拡張子と見ない（2 文字目より後に . がない）", () => {
    expect(normalizeFileName(".cas")).toBe(".cas.cas");
    expect(normalizeFileName(".hidden")).toBe(".hidden.cas");
  });

  it("2 文字目の . は拡張子と見る", () => {
    expect(normalizeFileName("a.")).toBe("a.");
    expect(normalizeFileName("a.x")).toBe("a.x");
  });

  it("前後の空白を落とす（中の空白は残す）", () => {
    expect(normalizeFileName("  my prog.cas \t")).toBe("my prog.cas");
    expect(normalizeFileName(" prog ")).toBe("prog.cas");
  });

  it("空、または空白だけなら undefined", () => {
    expect(normalizeFileName("")).toBeUndefined();
    expect(normalizeFileName("   ")).toBeUndefined();
  });
});

describe("rename", () => {
  it("名前を変え、版を上げて知らせる", () => {
    const { editor, listener } = make();
    const before = editor.getVersion();
    editor.rename("tick.cas");
    expect(editor.getFileName()).toBe("tick.cas");
    expect(editor.getVersion()).toBeGreaterThan(before);
    expect(listener).toHaveBeenCalled();
  });

  it("拡張子がなければ .cas を足し、前後の空白を落とす", () => {
    const { editor } = make();
    editor.rename("  tick ");
    expect(editor.getFileName()).toBe("tick.cas");
  });

  it("空なら何も変えず、知らせない", () => {
    const { editor, listener } = make();
    editor.open("main.cas", VALID);
    listener.mockClear();
    editor.rename("  ");
    expect(editor.getFileName()).toBe("main.cas");
    expect(listener).not.toHaveBeenCalled();
  });

  it("同じ名前なら何もしない", () => {
    const { editor, listener } = make();
    editor.open("main.cas", VALID);
    const build = editor.getBuild();
    listener.mockClear();
    editor.rename("main.cas");
    expect(editor.getBuild()).toBe(build);
    expect(listener).not.toHaveBeenCalled();
  });

  it("中身は変えず、保存していない変更の印も変えない", () => {
    const { editor } = make();
    editor.open("main.cas", VALID);
    editor.rename("other.cas");
    expect(editor.getSource()).toBe(VALID);
    expect(editor.isDirty()).toBe(false);

    editor.setSource(VALID2);
    expect(editor.isDirty()).toBe(true);
    editor.rename("third.cas");
    expect(editor.isDirty()).toBe(true);
  });

  it("確認の窓は出さない", () => {
    const { editor, confirmDiscard } = make();
    editor.setSource(VALID);
    editor.rename("x.cas");
    expect(confirmDiscard).not.toHaveBeenCalled();
  });

  it("すぐにアセンブルし直し、エラーは新しい名前で報告される", () => {
    const { editor } = make();
    editor.open("old.cas", INVALID);
    expect(editor.getBuild().errors.some((e) => e.file === "old.cas")).toBe(true);
    editor.rename("new.cas");
    expect(editor.isBuildStale()).toBe(false);
    const errors = editor.getBuild().errors;
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e) => e.file === "new.cas")).toBe(true);
  });

  it("ラベルの表の file も新しい名前になる", () => {
    const { editor } = make();
    editor.open("old.cas", VALID);
    editor.rename("new.cas");
    const labels = editor.getBuild().labels;
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every((l) => l.file === "new.cas")).toBe(true);
  });

  it("待っているアセンブルがあればやめ、今のソースですぐにアセンブルする", () => {
    const { editor, listener } = make();
    editor.open("main.cas", INVALID);
    editor.setSource(VALID);
    expect(editor.isBuildStale()).toBe(true);
    editor.rename("renamed.cas");
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).not.toBeNull();
    const build = editor.getBuild();
    listener.mockClear();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getBuild()).toBe(build);
    expect(listener).not.toHaveBeenCalled();
  });

  it("名前を変えた後は、保存とイメージのダウンロードが新しい名前を使う", () => {
    const { editor, download } = make();
    editor.open("main.cas", VALID);
    editor.rename("prog");
    editor.save();
    expect(download).toHaveBeenLastCalledWith("prog.cas", VALID);
    editor.downloadImage();
    expect(download).toHaveBeenLastCalledWith("prog.hex", editor.getBuild().image);
  });
});
