// EditorController のブラウザへの自動の保存（docs/design/basic/frontend.md 3.3 節）と、
// 保存していない変更があっても中身が空なら「新規」「開く」で確かめないこと。
// localStorage の読み書きは作り物に差し替える。タイマーは Vitest の作り物で進める。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS, EDITOR_STORAGE_KEY, EditorController, parseSavedSource } from "#/editor/EditorController";

// エラーのないソース（docs/spec/casl2x/1-assembler.md）
const VALID = ["MAIN    START BEGIN", "        DS    16", "BEGIN   LAD   GR1,1", "        END", ""].join("\n");

function make(saved: string | null = null, confirmAnswer = true) {
  const confirmDiscard = vi.fn(() => confirmAnswer);
  const download = vi.fn<(fileName: string, text: string) => void>();
  const loadSaved = vi.fn(() => saved);
  const storeSaved = vi.fn<(text: string) => void>();
  const editor = new EditorController({ confirmDiscard, download, loadSaved, storeSaved });
  return { editor, confirmDiscard, download, loadSaved, storeSaved };
}

/** 最後に書き込んだもの。 */
function lastStored(storeSaved: { mock: { calls: [string][] } }): unknown {
  const calls = storeSaved.mock.calls;
  const last = calls[calls.length - 1];
  if (last === undefined) throw new Error("書き込んでいない");
  return JSON.parse(last[0]);
}

function savedText(fileName: string, source: string, dirty: boolean): string {
  return JSON.stringify({ fileName, source, dirty });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("鍵", () => {
  it("comet2x.editor", () => {
    expect(EDITOR_STORAGE_KEY).toBe("comet2x.editor");
  });
});

describe("開いたとき", () => {
  it("残したものがなければ untitled.cas の空のソースで、保存していない変更はない", () => {
    const { editor, loadSaved, storeSaved } = make(null);
    expect(loadSaved).toHaveBeenCalled();
    expect(editor.getFileName()).toBe("untitled.cas");
    expect(editor.getSource()).toBe("");
    expect(editor.isDirty()).toBe(false);
    expect(storeSaved).not.toHaveBeenCalled();
  });

  it("残した名前、中身、保存していない変更を戻す", () => {
    const { editor } = make(savedText("tick.cas", "A\n", true));
    expect(editor.getFileName()).toBe("tick.cas");
    expect(editor.getSource()).toBe("A\n");
    expect(editor.isDirty()).toBe(true);
  });

  it("保存していない変更がないものも、そのまま戻す", () => {
    const { editor } = make(savedText("tick.cas", "A\n", false));
    expect(editor.isDirty()).toBe(false);
  });

  it("戻した中身をアセンブルしておく", () => {
    const { editor } = make(savedText("main.cas", VALID, false));
    expect(editor.getBuild().image).not.toBeNull();
    expect(editor.isBuildStale()).toBe(false);
  });

  it("戻した後、ダウンロードしていなければ「新規」で確かめる", () => {
    const { editor, confirmDiscard } = make(savedText("tick.cas", "A\n", true), false);
    editor.newFile();
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(editor.getFileName()).toBe("tick.cas");
  });

  it("戻した後、ダウンロード済みなら「新規」で確かめない", () => {
    const { editor, confirmDiscard } = make(savedText("tick.cas", "A\n", false));
    editor.newFile();
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(editor.getFileName()).toBe("untitled.cas");
  });

  it.each([
    ["JSON でない", "{"],
    ["null", "null"],
    ["配列", "[]"],
    ["名前がない", JSON.stringify({ source: "A", dirty: false })],
    ["中身が文字列でない", JSON.stringify({ fileName: "a.cas", source: 1, dirty: false })],
    ["dirty が真偽値でない", JSON.stringify({ fileName: "a.cas", source: "A", dirty: "true" })],
  ])("読めない値（%s）は無いものとして扱う", (_, text) => {
    const { editor } = make(text);
    expect(editor.getFileName()).toBe("untitled.cas");
    expect(editor.getSource()).toBe("");
    expect(editor.isDirty()).toBe(false);
  });
});

describe("parseSavedSource", () => {
  it("形の合う JSON を読む", () => {
    expect(parseSavedSource(savedText("a.cas", "X", true))).toEqual({ fileName: "a.cas", source: "X", dirty: true });
  });

  it("null は undefined", () => {
    expect(parseSavedSource(null)).toBeUndefined();
  });
});

describe("書き込む時機", () => {
  it("書き換えたら、300ms 空いてから書き込む", () => {
    const { editor, storeSaved } = make();
    editor.setSource("A");
    expect(storeSaved).not.toHaveBeenCalled();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS - 1);
    expect(storeSaved).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(storeSaved).toHaveBeenCalledTimes(1);
    expect(lastStored(storeSaved)).toEqual({ fileName: "untitled.cas", source: "A", dirty: true });
  });

  it("書き換えるたびに数え直し、最後の中身を 1 回だけ書き込む", () => {
    const { editor, storeSaved } = make();
    editor.setSource("A");
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS - 1);
    editor.setSource("AB");
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS - 1);
    expect(storeSaved).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(storeSaved).toHaveBeenCalledTimes(1);
    expect(lastStored(storeSaved)).toEqual({ fileName: "untitled.cas", source: "AB", dirty: true });
  });

  it("「開く」ですぐに書き込む", () => {
    const { editor, storeSaved } = make();
    editor.open("tick.cas", "B");
    expect(lastStored(storeSaved)).toEqual({ fileName: "tick.cas", source: "B", dirty: false });
  });

  it("「新規」ですぐに書き込む", () => {
    const { editor, storeSaved } = make(savedText("tick.cas", "B", false));
    editor.newFile();
    expect(lastStored(storeSaved)).toEqual({ fileName: "untitled.cas", source: "", dirty: false });
  });

  it("捨てないと答えたら書き込まない", () => {
    const { editor, storeSaved } = make(savedText("tick.cas", "B", true), false);
    editor.newFile();
    editor.open("x.cas", "X");
    expect(storeSaved).not.toHaveBeenCalled();
  });

  it("名前を変えたらすぐに書き込む。保存していない変更は変えない", () => {
    const { editor, storeSaved } = make(savedText("tick.cas", "B", true));
    editor.rename("main");
    expect(lastStored(storeSaved)).toEqual({ fileName: "main.cas", source: "B", dirty: true });
  });

  it("書き換えた直後に名前を変えても、今の中身を書き込む", () => {
    const { editor, storeSaved } = make();
    editor.setSource("A");
    editor.rename("main.cas");
    expect(lastStored(storeSaved)).toEqual({ fileName: "main.cas", source: "A", dirty: true });
  });

  it("「保存」で変更がなくなったら、すぐに書き込む", () => {
    const { editor, storeSaved } = make(savedText("tick.cas", "B", true));
    editor.save();
    expect(lastStored(storeSaved)).toEqual({ fileName: "tick.cas", source: "B", dirty: false });
  });

  it("「保存」はダウンロードもする（localStorage への書き込みとは別）", () => {
    const { editor, download } = make(savedText("tick.cas", "B", true));
    editor.save();
    expect(download).toHaveBeenCalledWith("tick.cas", "B");
  });
});

describe("中身が空なら確かめない", () => {
  it("書き換えて空に戻したとき、「新規」で確かめない", () => {
    const { editor, confirmDiscard } = make(null, false);
    editor.open("tick.cas", "B");
    editor.setSource("");
    expect(editor.isDirty()).toBe(true);
    editor.newFile();
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(editor.getFileName()).toBe("untitled.cas");
  });

  it("書き換えて空に戻したとき、「開く」で確かめない", () => {
    const { editor, confirmDiscard } = make(null, false);
    editor.setSource("A");
    editor.setSource("");
    editor.open("tick.cas", "B");
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(editor.getSource()).toBe("B");
  });

  it("中身が空白だけなら空ではないので確かめる", () => {
    const { editor, confirmDiscard } = make(null, false);
    editor.setSource(" ");
    editor.newFile();
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
  });
});
