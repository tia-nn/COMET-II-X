// EditorController の自動のアセンブルとリンク（docs/design/basic/frontend.md 3.4 節）と、イメージのダウンロード（3.7 節）。
// 開いたとき、「新規」「開く」と構造の変更の後はすぐに、書き換えたら 300ms 空いてからアセンブルし直す。前に成功した結果は残さない。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS, imageFileName } from "#/editor/EditorController";
import { broken, make, program, zipOf } from "#/editor/test/editorHarness";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const TWO = zipOf({
  files: [
    { path: "main.cas", source: program("MAIN", ["        CALL  SUB", "        RET"]) },
    { path: "lib/sub.cas", source: program("SUB") },
  ],
  folders: [],
  link: ["main.cas", "lib/sub.cas"],
});

describe("待つ間", () => {
  it("300ms（仮置き）", () => {
    expect(ASSEMBLE_DELAY_MS).toBe(300);
  });
});

describe("開いたとき", () => {
  it("空の untitled.cas をすぐにアセンブルしてあり、プログラムがないのでエラーになる", () => {
    const { editor } = make();
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).toBeNull();
    expect(editor.getBuild().errors.length).toBeGreaterThan(0);
  });
});

describe("リンクの順のファイルを、その順に build に渡す", () => {
  it("ファイルをまたいだ呼び出しがリンクされ、イメージができる", () => {
    const { editor } = make();
    editor.openProject("p.zip", TWO);
    const build = editor.getBuild();
    expect(build.errors).toEqual([]);
    expect(build.image).not.toBeNull();
    expect(build.programs.map((p) => [p.name, p.file])).toEqual([
      ["MAIN", "main.cas"],
      ["SUB", "lib/sub.cas"],
    ]);
    // 先頭のプログラムは 0000 から
    expect(build.programs[0]?.base).toBe(0);
  });

  it("リンクから外したファイルのラベルは見えず、リンクのエラーになる", () => {
    const { editor } = make();
    editor.openProject("p.zip", TWO);
    editor.unlink("lib/sub.cas");
    expect(editor.getBuild().image).toBeNull();
    expect(editor.getBuild().errors.some((e) => e.stage === "link")).toBe(true);
  });
});

describe("書き換えたとき", () => {
  it("すぐにはアセンブルせず、前の結果のまま待っている印が付き、知らせる", () => {
    const { editor, listener } = make();
    const before = editor.getBuild();
    editor.setSource("untitled.cas", program("MAIN"));
    expect(editor.getSource("untitled.cas")).toBe(program("MAIN"));
    expect(editor.isBuildStale()).toBe(true);
    expect(editor.getBuild()).toBe(before);
    expect(listener).toHaveBeenCalled();
  });

  it("300ms 空いたらアセンブルし直し、版を上げて知らせる", () => {
    const { editor, listener } = make();
    editor.setSource("untitled.cas", program("MAIN"));
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS - 1);
    expect(editor.isBuildStale()).toBe(true);
    const version = editor.getVersion();
    listener.mockClear();
    vi.advanceTimersByTime(1);
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).not.toBeNull();
    expect(editor.getVersion()).toBeGreaterThan(version);
    expect(listener).toHaveBeenCalled();
  });

  it("書き換えるたびに数え直す", () => {
    const { editor } = make();
    editor.setSource("untitled.cas", "a");
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS - 1);
    editor.setSource("untitled.cas", program("MAIN"));
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS - 1);
    expect(editor.isBuildStale()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(editor.getBuild().image).not.toBeNull();
  });

  it("同じ中身なら何もしない", () => {
    const { editor, listener } = make();
    editor.setSource("untitled.cas", "");
    expect(editor.isBuildStale()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });

  it("ないファイルへの書き換えは何もしない", () => {
    const { editor, listener } = make();
    editor.setSource("nothing.cas", "abc");
    expect(editor.getFiles()).toEqual(["untitled.cas"]);
    expect(listener).not.toHaveBeenCalled();
  });

  it("エラーのあるソースにすると、前に成功した結果は残さない", () => {
    const { editor } = make();
    editor.setSource("untitled.cas", program("MAIN"));
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    editor.setSource("untitled.cas", broken("MAIN"));
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getBuild().image).toBeNull();
  });

  it("待っている間に名前を変えたら、すぐに今の中身でアセンブルし直し、待つのをやめる", () => {
    const { editor } = make();
    editor.setSource("untitled.cas", program("MAIN"));
    editor.rename("untitled.cas", "main.cas");
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).not.toBeNull();
    expect(editor.getBuild().programs[0]?.file).toBe("main.cas");
  });
});

describe("イメージのダウンロード（3.7 節）", () => {
  it("プロジェクトの名前に .hex を付けた名前で、今の結果のイメージをダウンロードさせる", () => {
    const { editor, download } = make();
    editor.openProject("kernel.zip", TWO);
    editor.downloadImage();
    expect(download).toHaveBeenCalledWith("kernel.hex", editor.getBuild().image);
    expect(imageFileName("kernel")).toBe("kernel.hex");
  });

  it("エラーがあるときは何もしない", () => {
    const { editor, download } = make();
    editor.downloadImage();
    expect(download).not.toHaveBeenCalled();
  });

  it("書き換えた後、まだアセンブルし直していないときは何もしない", () => {
    const { editor, download } = make();
    editor.openProject("kernel.zip", TWO);
    editor.setSource("main.cas", program("MAIN"));
    editor.downloadImage();
    expect(download).not.toHaveBeenCalled();
  });

  it("保存していない変更の印は変えない", () => {
    const { editor } = make();
    editor.openProject("kernel.zip", TWO);
    editor.downloadImage();
    expect(editor.isDirty()).toBe(false);
  });
});

describe("dispose", () => {
  it("待っているアセンブルをやめる", () => {
    const { editor, listener } = make();
    editor.setSource("untitled.cas", program("MAIN"));
    listener.mockClear();
    editor.dispose();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(listener).not.toHaveBeenCalled();
  });
});
