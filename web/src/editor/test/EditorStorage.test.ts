// EditorController のブラウザへの自動の保存（docs/design/basic/frontend.md 3.3 節）。
// localStorage は作り物（loadSaved と storeSaved）にし、書き込んだ文字列を確かめる。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS, EDITOR_STORAGE_KEY } from "#/editor/EditorController";
import { broken, make, program, zipOf } from "#/editor/test/editorHarness";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function saved(value: object): string {
  return JSON.stringify(value);
}

const STORED = {
  name: "kernel",
  files: [
    { path: "boot.cas", source: program("BOOT") },
    { path: "lib/a.cas", source: "; a" },
  ],
  folders: ["lib", "empty"],
  link: ["boot.cas"],
  selected: "lib/a.cas",
  dirty: true,
};

describe("鍵", () => {
  it("comet2x.project（仮置き）", () => {
    expect(EDITOR_STORAGE_KEY).toBe("comet2x.project");
  });
});

describe("開いたとき", () => {
  it("残したものがあれば戻す。保存していない変更があるかと選んでいるファイルも戻す", () => {
    const { editor } = make({ saved: saved(STORED) });
    expect(editor.getProjectName()).toBe("kernel");
    expect(editor.getFiles()).toEqual(["lib/a.cas", "boot.cas"]);
    expect([...editor.getFolders()].sort()).toEqual(["empty", "lib"]);
    expect(editor.getLinkOrder()).toEqual(["boot.cas"]);
    expect(editor.getSelected()).toBe("lib/a.cas");
    expect(editor.getSource("lib/a.cas")).toBe("; a");
    expect(editor.isDirty()).toBe(true);
  });

  it("戻したプロジェクトをすぐにアセンブルしてある", () => {
    const { editor } = make({ saved: saved(STORED) });
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().programs.map((p) => p.file)).toEqual(["boot.cas"]);
  });

  it("リンクしないファイルもすぐにアセンブルしてあり、そのエラーを出す", () => {
    const { editor } = make({ saved: saved({ ...STORED, files: [...STORED.files, { path: "old.cas", source: broken("OLD") }] }) });
    expect(editor.getUnlinkedErrors().some((e) => e.file === "old.cas")).toBe(true);
  });

  it("保存していない変更がない状態も戻す", () => {
    const { editor } = make({ saved: saved({ ...STORED, dirty: false }) });
    expect(editor.isDirty()).toBe(false);
  });

  it.each([
    ["JSON でない", "{"],
    ["null", "null"],
    ["名前がない", saved({ ...STORED, name: undefined })],
    ["files の形が違う", saved({ ...STORED, files: [{ path: "a.cas" }] })],
    ["folders が配列でない", saved({ ...STORED, folders: "lib" })],
    ["link に文字列でないもの", saved({ ...STORED, link: [1] })],
    ["dirty が真偽でない", saved({ ...STORED, dirty: "yes" })],
    ["段階 4a の形", saved({ name: "a.cas", source: "x", dirty: false })],
  ])("読めない値（%s）は無いものとして、「新規」と同じプロジェクトにする", (_, value) => {
    const { editor } = make({ saved: value });
    expect(editor.getProjectName()).toBe("untitled");
    expect(editor.getFiles()).toEqual(["untitled.cas"]);
    expect(editor.getLinkOrder()).toEqual(["untitled.cas"]);
    expect(editor.getSelected()).toBe("untitled.cas");
    expect(editor.isDirty()).toBe(false);
  });
});

describe("書き込み", () => {
  /** 最後に書き込んだものを読む。 */
  function last(storeSaved: ReturnType<typeof make>["storeSaved"]) {
    const text = storeSaved.mock.calls.at(-1)?.[0];
    return text === undefined ? undefined : JSON.parse(text);
  }

  it("中身を書き換えたら、300ms 空いてから書き込む", () => {
    const { editor, storeSaved } = make();
    editor.setSource("untitled.cas", "abc");
    expect(storeSaved).not.toHaveBeenCalled();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(last(storeSaved)).toEqual({
      name: "untitled",
      files: [{ path: "untitled.cas", source: "abc" }],
      folders: [],
      link: ["untitled.cas"],
      selected: "untitled.cas",
      dirty: true,
    });
  });

  it.each<[string, (e: ReturnType<typeof make>["editor"]) => void]>([
    ["新しいファイル", (e) => e.newFile()],
    ["新しいフォルダ", (e) => e.newFolder()],
    ["名前の変更", (e) => e.rename("untitled.cas", "a.cas")],
    ["削除", (e) => e.remove("untitled.cas")],
    ["外す", (e) => e.unlink("untitled.cas")],
    ["プロジェクトの名前", (e) => e.renameProject("os")],
    [
      "選ぶ",
      (e) => {
        e.newFile();
        e.select("untitled.cas");
      },
    ],
    ["「新規」", (e) => e.newProject()],
  ])("%sの後はすぐに書き込む", (_, act) => {
    const { editor, storeSaved } = make();
    act(editor);
    expect(storeSaved).toHaveBeenCalled();
    const stored = last(storeSaved);
    expect(stored.name).toBe(editor.getProjectName());
    expect(stored.link).toEqual(editor.getLinkOrder());
    expect(stored.selected).toBe(editor.getSelected() ?? null);
    expect(stored.dirty).toBe(editor.isDirty());
  });

  it("「開く」の後はすぐに書き込む", () => {
    const { editor, storeSaved } = make();
    editor.openProject("os.zip", zipOf({ files: [{ path: "k/boot.cas", source: "b" }], folders: ["k", "empty"], link: ["k/boot.cas"] }));
    const stored = last(storeSaved);
    expect(stored.name).toBe("os");
    expect(stored.files).toEqual([{ path: "k/boot.cas", source: "b" }]);
    expect(stored.folders.sort()).toEqual(["empty", "k"]);
    expect(stored.selected).toBe("k/boot.cas");
    expect(stored.dirty).toBe(false);
  });

  it("ファイルがなければ selected は null", () => {
    const { editor, storeSaved } = make();
    editor.remove("untitled.cas");
    expect(last(storeSaved).selected).toBeNull();
  });

  it("「保存」で保存していない変更をなくしても、書き込んだものは消えない", () => {
    const { editor, storeSaved } = make();
    editor.setSource("untitled.cas", "abc");
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    editor.saveProject();
    const stored = last(storeSaved);
    expect(stored.files).toEqual([{ path: "untitled.cas", source: "abc" }]);
    expect(stored.dirty).toBe(false);
  });

  it("書き込んだものから開き直すと、同じプロジェクトに戻る", () => {
    const first = make();
    first.editor.openProject(
      "os.zip",
      zipOf({
        files: [
          { path: "k/boot.cas", source: "b" },
          { path: "m.cas", source: "m" },
        ],
        folders: ["k", "x/y"],
        link: ["m.cas", "k/boot.cas"],
      }),
    );
    first.editor.select("k/boot.cas");
    first.editor.setSource("m.cas", "m2");
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    const second = make({ saved: first.storage.value });
    expect(second.editor.getProjectName()).toBe("os");
    expect(second.editor.getFiles()).toEqual(first.editor.getFiles());
    expect([...second.editor.getFolders()].sort()).toEqual([...first.editor.getFolders()].sort());
    expect(second.editor.getLinkOrder()).toEqual(["m.cas", "k/boot.cas"]);
    expect(second.editor.getSelected()).toBe("k/boot.cas");
    expect(second.editor.getSource("m.cas")).toBe("m2");
    expect(second.editor.isDirty()).toBe(true);
  });
});
