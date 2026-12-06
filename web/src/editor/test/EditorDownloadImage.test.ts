// EditorController.downloadImage（docs/design/basic/frontend.md 3.7 節）: 今の結果のイメージを、
// ソースの名前の拡張子を .hex にした名前でダウンロードさせる。エラーがあるとき、アセンブルし直す前は何もしない。
// 保存していない変更の印は変えない。アセンブラは本物の Casl2x を使い、タイマーとダウンロードは作り物にする。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS, EditorController } from "#/editor/EditorController";

// エラーのないソースと、エラーのあるソース（EditorAssemble.test.ts と同じ）
const VALID = ["MAIN    START BEGIN", "        DS    16", "BEGIN   LAD   GR1,1", "        LAD   GR2,2", "        END", ""].join("\n");
const VALID2 = ["MAIN    START BEGIN", "        DS    16", "BEGIN   LAD   GR3,3", "        END", ""].join("\n");
const INVALID = ["MAIN    START BEGIN", "        DS    16", "BEGIN   NOSUCH GR1,1", "        END", ""].join("\n");

function make() {
  const download = vi.fn<(fileName: string, text: string) => void>();
  const editor = new EditorController({ confirmDiscard: () => true, download, loadSaved: () => null, storeSaved: () => {} });
  return { editor, download };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("downloadImage", () => {
  it("今の結果のイメージを、拡張子を .hex にした名前でダウンロードさせる", () => {
    const { editor, download } = make();
    editor.open("main.cas", VALID);
    const image = editor.getBuild().image;
    expect(image).not.toBeNull();
    editor.downloadImage();
    expect(download).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledWith("main.hex", image);
  });

  it("拡張子のない名前には .hex を足す", () => {
    const { editor, download } = make();
    editor.open("prog", VALID);
    editor.downloadImage();
    expect(download).toHaveBeenCalledWith("prog.hex", editor.getBuild().image);
  });

  it("エラーがあれば何もしない", () => {
    const { editor, download } = make();
    editor.open("main.cas", INVALID);
    expect(editor.getBuild().image).toBeNull();
    editor.downloadImage();
    expect(download).not.toHaveBeenCalled();
  });

  it("開いた直後（空のソースでエラー）は何もしない", () => {
    const { editor, download } = make();
    editor.downloadImage();
    expect(download).not.toHaveBeenCalled();
  });

  it("書き換えた後、アセンブルし直すまでは何もせず、し直したら新しいイメージを落とす", () => {
    const { editor, download } = make();
    editor.open("main.cas", VALID);
    const before = editor.getBuild().image;
    editor.setSource(VALID2);
    editor.downloadImage();
    expect(download).not.toHaveBeenCalled();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    const after = editor.getBuild().image;
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);
    editor.downloadImage();
    expect(download).toHaveBeenCalledWith("main.hex", after);
  });

  it("保存していない変更の印は変えない", () => {
    const { editor } = make();
    editor.open("main.cas", VALID);
    editor.setSource(VALID2);
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.isDirty()).toBe(true);
    editor.downloadImage();
    expect(editor.isDirty()).toBe(true);
  });

  it("ソースはダウンロードさせない（保存とは別）", () => {
    const { editor, download } = make();
    editor.open("main.cas", VALID);
    editor.downloadImage();
    expect(download).not.toHaveBeenCalledWith("main.cas", expect.anything());
  });
});
