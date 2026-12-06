// EditorController の自動のアセンブル（docs/design/basic/frontend.md 3.4 節）。
// 開いたとき、「新規」「開く」の後はすぐに、書き換えたら 300ms 空いてからアセンブルし直す。前に成功した結果は残さない。
// アセンブラは sim/dist/ の本物の Casl2x を使い、タイマーは Vitest の作り物で進める。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS, EditorController } from "#/editor/EditorController";

// エラーのないソース（docs/spec/casl2x/1-assembler.md）。最初のプログラムの実行開始番地は 0010 にする（2.1 節）
const VALID = ["MAIN    START BEGIN", "        DS    16", "BEGIN   LAD   GR1,1", "        LAD   GR2,2", "        END", ""].join("\n");
// 3 行目にエラーのあるソース（命令の名前がない）
const INVALID = ["MAIN    START BEGIN", "        DS    16", "BEGIN   NOSUCH GR1,1", "        END", ""].join("\n");

function make(confirmAnswer = true) {
  const editor = new EditorController({ confirmDiscard: () => confirmAnswer, download: () => {}, loadSaved: () => null, storeSaved: () => {} });
  const listener = vi.fn();
  editor.subscribe(listener);
  return { editor, listener };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("待つ間", () => {
  it("300ms（仮置き）", () => {
    expect(ASSEMBLE_DELAY_MS).toBe(300);
  });
});

describe("開いたとき", () => {
  it("空のソースをすぐにアセンブルしてあり、START がないので行のないエラーになる", () => {
    const { editor } = make();
    expect(editor.isBuildStale()).toBe(false);
    const build = editor.getBuild();
    expect(build.image).toBeNull();
    expect(build.errors.length).toBeGreaterThan(0);
    expect(build.errors.every((e) => e.line === 0)).toBe(true);
  });
});

describe("書き換えたとき", () => {
  it("すぐにはアセンブルせず、前の結果のまま待っている印が付く", () => {
    const { editor } = make();
    const before = editor.getBuild();
    editor.setSource(VALID);
    expect(editor.isBuildStale()).toBe(true);
    expect(editor.getBuild()).toBe(before);
  });

  it("300ms 空いたら今のソースをアセンブルし直し、版を上げて知らせる", () => {
    const { editor, listener } = make();
    editor.setSource(VALID);
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS - 1);
    expect(editor.isBuildStale()).toBe(true);
    const version = editor.getVersion();
    listener.mockClear();
    vi.advanceTimersByTime(1);
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).not.toBeNull();
    expect(editor.getBuild().errors).toEqual([]);
    expect(editor.getVersion()).toBeGreaterThan(version);
    expect(listener).toHaveBeenCalled();
  });

  it("書き換えるたびに待つ間を数え直し、最後のソースだけをアセンブルする", () => {
    const { editor } = make();
    editor.setSource(INVALID);
    vi.advanceTimersByTime(200);
    editor.setSource(VALID);
    vi.advanceTimersByTime(200);
    expect(editor.isBuildStale()).toBe(true);
    vi.advanceTimersByTime(100);
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().errors).toEqual([]);
  });

  it("エラーのあるソースにすると、前に成功した結果は残さず、イメージがなくなる", () => {
    const { editor } = make();
    editor.setSource(VALID);
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    editor.setSource(INVALID);
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    const build = editor.getBuild();
    expect(build.image).toBeNull();
    expect(build.lines).toEqual([]);
    expect(build.errors.some((e) => e.line === 3)).toBe(true);
  });

  it("エラーは今のファイルの名前で報告される", () => {
    const { editor } = make();
    editor.open("main.cas", "");
    editor.setSource(INVALID);
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getBuild().errors.every((e) => e.file === "main.cas")).toBe(true);
  });

  it("同じ中身なら、待ちに入らない", () => {
    const { editor } = make();
    editor.setSource("");
    expect(editor.isBuildStale()).toBe(false);
  });
});

describe("「開く」と「新規」", () => {
  it("「開く」の後はすぐにアセンブルする", () => {
    const { editor } = make();
    editor.open("main.cas", VALID);
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).not.toBeNull();
    expect(editor.getBuild().lines.every((l) => l.file === "main.cas")).toBe(true);
  });

  it("待っているアセンブルがあっても、「開く」の中身ですぐにアセンブルし、待ちはやめる", () => {
    const { editor } = make();
    editor.setSource(INVALID);
    editor.open("main.cas", VALID);
    expect(editor.isBuildStale()).toBe(false);
    const build = editor.getBuild();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    // 前の書き換えのアセンブルが後から走って、結果を差し替えない
    expect(editor.getBuild()).toBe(build);
    expect(build.errors).toEqual([]);
  });

  it("「新規」の後もすぐにアセンブルする（空のソースなのでエラー）", () => {
    const { editor } = make();
    editor.open("main.cas", VALID);
    editor.newFile();
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).toBeNull();
  });

  it("捨てるのを断ったら、ソースも結果も変えず、待っているアセンブルも続ける", () => {
    const { editor } = make(false);
    editor.setSource(VALID);
    const build = editor.getBuild();
    editor.newFile();
    expect(editor.getSource()).toBe(VALID);
    expect(editor.getBuild()).toBe(build);
    expect(editor.isBuildStale()).toBe(true);
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getBuild().errors).toEqual([]);
  });
});

describe("dispose", () => {
  it("待っているアセンブルをやめる", () => {
    const { editor, listener } = make();
    editor.setSource(VALID);
    const build = editor.getBuild();
    editor.dispose();
    listener.mockClear();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getBuild()).toBe(build);
    expect(listener).not.toHaveBeenCalled();
  });
});
