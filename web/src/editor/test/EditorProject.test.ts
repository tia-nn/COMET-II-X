// EditorController のプロジェクト（docs/design/basic/frontend.md 3.3 節）: 開いた直後、「新規」「開く」「保存」、
// プロジェクトの名前、保存していない変更、捨ててよいかの確認。
import { strToU8, unzipSync, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS, MESSAGES } from "#/editor/EditorController";
import { readProjectZip } from "#/editor/projectZip";
import { make, program, zipOf } from "#/editor/test/editorHarness";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const DISCARD = "保存していない変更があります。捨ててよいですか？";

/** 中身のある 2 つのファイルのプロジェクトの zip。 */
const TWO_FILES = zipOf({
  files: [
    { path: "kernel/boot.cas", source: program("BOOT") },
    { path: "main.cas", source: program("MAIN") },
  ],
  folders: ["kernel", "docs"],
  link: ["main.cas", "kernel/boot.cas"],
});

describe("開いた直後（ブラウザに何も残していない）", () => {
  it("「新規」と同じ: 名前 untitled、空の untitled.cas を 1 つ、リンクの順に入れて選んでいる", () => {
    const { editor } = make();
    expect(editor.getProjectName()).toBe("untitled");
    expect(editor.getFiles()).toEqual(["untitled.cas"]);
    expect(editor.getFolders()).toEqual([]);
    expect(editor.getLinkOrder()).toEqual(["untitled.cas"]);
    expect(editor.getSelected()).toBe("untitled.cas");
    expect(editor.getSource("untitled.cas")).toBe("");
    expect(editor.isDirty()).toBe(false);
  });
});

describe("「新規」", () => {
  it("名前 untitled、空の untitled.cas だけのプロジェクトにし、保存していない変更をなくす", () => {
    const { editor } = make();
    editor.openProject("os.zip", TWO_FILES);
    editor.setSource("main.cas", "x");
    editor.newProject();
    expect(editor.getProjectName()).toBe("untitled");
    expect(editor.getFiles()).toEqual(["untitled.cas"]);
    expect(editor.getFolders()).toEqual([]);
    expect(editor.getLinkOrder()).toEqual(["untitled.cas"]);
    expect(editor.getSelected()).toBe("untitled.cas");
    expect(editor.isDirty()).toBe(false);
  });

  it("保存していない変更があり、中身のあるファイルがあれば確かめ、キャンセルなら何も変えない", () => {
    const { editor, confirm } = make({ confirm: false });
    editor.setSource("untitled.cas", "abc");
    editor.newProject();
    expect(confirm).toHaveBeenCalledWith(DISCARD);
    expect(editor.getSource("untitled.cas")).toBe("abc");
    expect(editor.isDirty()).toBe(true);
  });

  it("保存していない変更がなければ確かめない", () => {
    const { editor, confirm } = make();
    editor.openProject("os.zip", TWO_FILES);
    editor.newProject();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("保存していない変更があっても、すべてのファイルが空なら確かめない", () => {
    const { editor, confirm } = make();
    editor.newFile();
    expect(editor.isDirty()).toBe(true);
    editor.newProject();
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("「開く」", () => {
  it("zip の中身でプロジェクトを置き換える。名前は zip のファイル名から .zip を落としたもの", () => {
    const { editor } = make();
    editor.openProject("my-os.zip", TWO_FILES);
    expect(editor.getProjectName()).toBe("my-os");
    expect(editor.getFiles()).toEqual(["kernel/boot.cas", "main.cas"]);
    expect([...editor.getFolders()].sort()).toEqual(["docs", "kernel"]);
    expect(editor.getLinkOrder()).toEqual(["main.cas", "kernel/boot.cas"]);
    expect(editor.getSource("main.cas")).toBe(program("MAIN"));
    expect(editor.isDirty()).toBe(false);
  });

  it("リンクの順の最初のファイルを選ぶ", () => {
    const { editor } = make();
    editor.openProject("os.zip", TWO_FILES);
    expect(editor.getSelected()).toBe("main.cas");
  });

  it("リンクの順が空なら、ツリーの並びの最初のファイルを選ぶ", () => {
    const { editor } = make();
    editor.openProject(
      "os.zip",
      zipOf({
        files: [
          { path: "z.cas", source: "" },
          { path: "lib/a.cas", source: "" },
        ],
        folders: [],
        link: [],
      }),
    );
    expect(editor.getLinkOrder()).toEqual([]);
    expect(editor.getSelected()).toBe("lib/a.cas");
  });

  it("ファイルがなければ、何も選ばない", () => {
    const { editor } = make();
    editor.openProject("empty.zip", zipOf({ files: [], folders: ["a"], link: [] }));
    expect(editor.getFiles()).toEqual([]);
    expect(editor.getSelected()).toBeUndefined();
  });

  it("開いた後、すぐにアセンブルしてリンクし直す", () => {
    const { editor } = make();
    editor.openProject("os.zip", TWO_FILES);
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().image).not.toBeNull();
    expect(editor.getBuild().programs.map((p) => p.file)).toEqual(["main.cas", "kernel/boot.cas"]);
  });

  it(".cas でないファイルがあれば、開いた後に数を知らせる", () => {
    const { editor, alert } = make();
    editor.openProject("os.zip", zipSync({ "main.cas": strToU8(""), "README.md": strToU8(""), "a.txt": strToU8("") }));
    expect(editor.getFiles()).toEqual(["main.cas"]);
    expect(alert).toHaveBeenCalledWith(".cas でない 2 個のファイルは読みませんでした。保存し直すと、zip に入りません。");
  });

  it("zip として読めなければ知らせ、何も変えない。確かめもしない", () => {
    const { editor, alert, confirm } = make();
    editor.setSource("untitled.cas", "abc");
    editor.openProject("bad.zip", new TextEncoder().encode("not a zip"));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]?.[0]).toContain("bad.zip");
    expect(confirm).not.toHaveBeenCalled();
    expect(editor.getSource("untitled.cas")).toBe("abc");
    expect(editor.getProjectName()).toBe("untitled");
  });

  it("保存していない変更があれば読んだ後に確かめ、キャンセルなら何も変えない", () => {
    const { editor, confirm } = make({ confirm: false });
    editor.setSource("untitled.cas", "abc");
    editor.openProject("os.zip", TWO_FILES);
    expect(confirm).toHaveBeenCalledWith(DISCARD);
    expect(editor.getProjectName()).toBe("untitled");
    expect(editor.getSource("untitled.cas")).toBe("abc");
  });

  it("待っているアセンブルをやめ、すぐにアセンブルした結果にする", () => {
    const { editor } = make();
    editor.setSource("untitled.cas", "abc");
    editor.openProject("os.zip", TWO_FILES);
    expect(editor.isBuildStale()).toBe(false);
    const build = editor.getBuild();
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getBuild()).toBe(build);
  });
});

describe("「保存」", () => {
  it("名前.zip をダウンロードさせ、中身は開けば同じプロジェクトに戻る", () => {
    const { editor, download } = make();
    editor.openProject("os.zip", TWO_FILES);
    editor.setSource("main.cas", program("MAIN2"));
    editor.saveProject();
    expect(download).toHaveBeenCalledTimes(1);
    const [name, data] = download.mock.calls[0] ?? [];
    expect(name).toBe("os.zip");
    expect(data).toBeInstanceOf(Uint8Array);
    const read = readProjectZip(data as Uint8Array);
    expect(read.files.map((f) => f.path).sort()).toEqual(["kernel/boot.cas", "main.cas"]);
    expect(read.files.find((f) => f.path === "main.cas")?.source).toBe(program("MAIN2"));
    expect(read.folders.sort()).toEqual(["docs", "kernel"]);
    expect(read.link).toEqual(["main.cas", "kernel/boot.cas"]);
  });

  it("頭に project.json を入れる", () => {
    const { editor, download } = make();
    editor.saveProject();
    const data = download.mock.calls[0]?.[1] as Uint8Array;
    expect(Object.keys(unzipSync(data))).toContain("project.json");
  });

  it("保存していない変更をなくし、知らせる", () => {
    const { editor, listener } = make();
    editor.setSource("untitled.cas", "abc");
    listener.mockClear();
    editor.saveProject();
    expect(editor.isDirty()).toBe(false);
    expect(listener).toHaveBeenCalled();
  });

  it("変更がないときもダウンロードさせる", () => {
    const { editor, download } = make();
    editor.saveProject();
    expect(download).toHaveBeenCalledTimes(1);
  });
});

describe("プロジェクトの名前", () => {
  it("前後の空白を落として変え、知らせる。保存していない変更は付かない", () => {
    const { editor, listener } = make();
    editor.renameProject("  kernel  ");
    expect(editor.getProjectName()).toBe("kernel");
    expect(editor.isDirty()).toBe(false);
    expect(listener).toHaveBeenCalled();
  });

  it("空になるなら何も変えない", () => {
    const { editor, listener } = make();
    editor.renameProject("   ");
    expect(editor.getProjectName()).toBe("untitled");
    expect(listener).not.toHaveBeenCalled();
  });

  it("保存していない変更があれば残す", () => {
    const { editor } = make();
    editor.setSource("untitled.cas", "abc");
    editor.renameProject("kernel");
    expect(editor.isDirty()).toBe(true);
  });

  it("アセンブルし直さない", () => {
    const { editor } = make();
    const build = editor.getBuild();
    editor.renameProject("kernel");
    expect(editor.getBuild()).toBe(build);
  });

  it("保存の zip の名前に使う", () => {
    const { editor, download } = make();
    editor.renameProject("kernel");
    editor.saveProject();
    expect(download.mock.calls[0]?.[0]).toBe("kernel.zip");
  });
});

describe("保存していない変更", () => {
  it("中身を書き換えたら付く。同じ中身なら付かない", () => {
    const { editor } = make();
    editor.setSource("untitled.cas", "");
    expect(editor.isDirty()).toBe(false);
    editor.setSource("untitled.cas", "a");
    expect(editor.isDirty()).toBe(true);
  });

  it.each<[string, (e: ReturnType<typeof make>["editor"]) => void]>([
    ["ファイルを作った", (e) => e.newFile()],
    ["フォルダを作った", (e) => e.newFolder()],
    ["ファイルを加えた", (e) => e.addFiles([{ name: "a.cas", text: "" }])],
    ["名前を変えた", (e) => e.rename("main.cas", "main2.cas")],
    ["消した", (e) => e.remove("main.cas")],
    ["リンクの順で動かした", (e) => e.moveDown("main.cas")],
    ["リンクの順から外した", (e) => e.unlink("main.cas")],
    [
      "リンクの順に足した",
      (e) => {
        e.unlink("main.cas");
        e.saveProject();
        e.link("main.cas");
      },
    ],
  ])("%sら付く", (_, act) => {
    const { editor } = make();
    editor.openProject("os.zip", TWO_FILES);
    expect(editor.isDirty()).toBe(false);
    act(editor);
    expect(editor.isDirty()).toBe(true);
  });

  it("ファイルを選んでも付かない", () => {
    const { editor } = make();
    editor.openProject("os.zip", TWO_FILES);
    editor.select("kernel/boot.cas");
    expect(editor.isDirty()).toBe(false);
  });
});

describe("確かめと知らせの文", () => {
  it("設計書の文（仮置きのものも含む）", () => {
    expect(MESSAGES.discard).toBe(DISCARD);
    expect(MESSAGES.duplicate).toBe("同じ名前のファイルかフォルダがあります");
    expect(MESSAGES.invalidMove).toBe("その名前にはできません");
    expect(MESSAGES.skipped(3)).toBe(".cas でない 3 個のファイルは読みませんでした。保存し直すと、zip に入りません。");
  });
});
