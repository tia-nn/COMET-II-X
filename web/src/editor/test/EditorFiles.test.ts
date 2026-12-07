// EditorController のファイルとフォルダ（docs/design/basic/frontend.md 3.3 節の中身と名前の決まり、3.10 節）:
// 選ぶ、新しいファイル、新しいフォルダ、ファイルを加える、名前の変更、削除。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { make, program, zipOf } from "#/editor/test/editorHarness";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const DUPLICATE = "同じ名前のファイルかフォルダがあります";
const INVALID = "その名前にはできません";

/** 次のツリーのプロジェクトを開いたもの。リンクの順は main.cas、kernel/boot.cas、kernel/drivers/disk.cas。
 * kernel/ drivers/ disk.cas / boot.cas / lib/（空）/ main.cas / util.cas（リンクしない） */
function opened(options: Parameters<typeof make>[0] = {}) {
  const h = make(options);
  h.editor.openProject(
    "os.zip",
    zipOf({
      files: [
        { path: "kernel/boot.cas", source: program("BOOT") },
        { path: "kernel/drivers/disk.cas", source: program("DISK") },
        { path: "main.cas", source: program("MAIN") },
        { path: "util.cas", source: program("UTIL") },
      ],
      folders: ["kernel", "kernel/drivers", "lib"],
      link: ["main.cas", "kernel/boot.cas", "kernel/drivers/disk.cas"],
    }),
  );
  h.listener.mockClear();
  return h;
}

describe("ツリーの並び", () => {
  it("フォルダごとに、フォルダを先に、ファイルを後に、それぞれ名前の順", () => {
    const { editor } = opened();
    expect(editor.getFiles()).toEqual(["kernel/drivers/disk.cas", "kernel/boot.cas", "main.cas", "util.cas"]);
  });
});

describe("選ぶ", () => {
  it("ファイルを選び、知らせる", () => {
    const { editor, listener } = opened();
    editor.select("util.cas");
    expect(editor.getSelected()).toBe("util.cas");
    expect(listener).toHaveBeenCalled();
  });

  it("フォルダとないパスは選ばない", () => {
    const { editor } = opened();
    editor.select("kernel");
    editor.select("nothing.cas");
    expect(editor.getSelected()).toBe("main.cas");
  });

  it("アセンブルし直さない", () => {
    const { editor } = opened();
    const build = editor.getBuild();
    editor.select("util.cas");
    expect(editor.getBuild()).toBe(build);
  });
});

describe("新しいファイル", () => {
  it("選んでいるファイルと同じフォルダに untitled.cas を作り、選び、リンクの順の最後に入れる", () => {
    const { editor } = opened();
    editor.select("kernel/boot.cas");
    const path = editor.newFile();
    expect(path).toBe("kernel/untitled.cas");
    expect(editor.getFiles()).toContain("kernel/untitled.cas");
    expect(editor.getSource(path)).toBe("");
    expect(editor.getSelected()).toBe(path);
    expect(editor.getLinkOrder()).toEqual(["main.cas", "kernel/boot.cas", "kernel/drivers/disk.cas", "kernel/untitled.cas"]);
  });

  it("同じ名前があれば untitled-2.cas、untitled-3.cas …", () => {
    const { editor } = make();
    expect(editor.newFile()).toBe("untitled-2.cas");
    expect(editor.newFile()).toBe("untitled-3.cas");
  });

  it("同じ名前のフォルダがあっても重ならない名前にする", () => {
    const { editor } = make();
    editor.newProject();
    editor.rename("untitled.cas", "a.cas");
    editor.newFolder();
    editor.rename("folder", "untitled.cas");
    expect(editor.newFile()).toBe("untitled-2.cas");
  });

  it("ファイルがなければ頭に作る", () => {
    const { editor } = make();
    editor.remove("untitled.cas");
    expect(editor.getSelected()).toBeUndefined();
    expect(editor.newFile()).toBe("untitled.cas");
  });

  it("すぐにアセンブルし直す", () => {
    const { editor } = opened();
    editor.newFile();
    expect(editor.isBuildStale()).toBe(false);
    // 空のファイルにはプログラムがないので、リンクの結果は前と同じプログラムだけ
    expect(editor.getBuild().programs.map((p) => p.file)).toEqual(["main.cas", "kernel/boot.cas", "kernel/drivers/disk.cas"]);
  });
});

describe("新しいフォルダ", () => {
  it("選んでいるファイルと同じフォルダに folder を作る。ファイルとリンクの順と選んでいるファイルは変えない", () => {
    const { editor } = opened();
    editor.select("kernel/drivers/disk.cas");
    const path = editor.newFolder();
    expect(path).toBe("kernel/drivers/folder");
    expect(editor.getFolders()).toContain("kernel/drivers/folder");
    expect(editor.getFiles()).toHaveLength(4);
    expect(editor.getLinkOrder()).toHaveLength(3);
    expect(editor.getSelected()).toBe("kernel/drivers/disk.cas");
  });

  it("同じ名前があれば folder-2、folder-3 …", () => {
    const { editor } = make();
    expect(editor.newFolder()).toBe("folder");
    expect(editor.newFolder()).toBe("folder-2");
    expect(editor.newFolder()).toBe("folder-3");
  });
});

describe("ファイルを加える", () => {
  it("選んでいるファイルと同じフォルダに、選んだ順にリンクの順の最後に入れ、最後のものを選ぶ", () => {
    const { editor } = opened();
    editor.select("kernel/boot.cas");
    editor.addFiles([
      { name: "b.cas", text: program("B") },
      { name: "a.cas", text: program("A") },
    ]);
    expect(editor.getSource("kernel/b.cas")).toBe(program("B"));
    expect(editor.getSource("kernel/a.cas")).toBe(program("A"));
    expect(editor.getLinkOrder().slice(-2)).toEqual(["kernel/b.cas", "kernel/a.cas"]);
    expect(editor.getSelected()).toBe("kernel/a.cas");
  });

  it("同じパスのファイルがあれば確かめ、OK なら中身だけを置き換える（リンクの順は変えない）", () => {
    const { editor, confirm } = opened();
    editor.unlink("main.cas");
    editor.addFiles([{ name: "main.cas", text: "new" }]);
    expect(confirm).toHaveBeenCalledWith("main.cas を置き換えますか？");
    expect(editor.getSource("main.cas")).toBe("new");
    expect(editor.getLinkOrder()).not.toContain("main.cas");
  });

  it("置き換えをキャンセルしたファイルは加えず、ほかのファイルは加える", () => {
    const { editor } = opened({ confirm: false });
    editor.addFiles([
      { name: "main.cas", text: "new" },
      { name: "extra.cas", text: "" },
    ]);
    expect(editor.getSource("main.cas")).toBe(program("MAIN"));
    expect(editor.getFiles()).toContain("extra.cas");
    expect(editor.getSelected()).toBe("extra.cas");
  });

  it("すべてキャンセルしたら何も変えない", () => {
    const { editor, listener } = opened({ confirm: false });
    editor.addFiles([{ name: "main.cas", text: "new" }]);
    expect(editor.isDirty()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("名前の変更（ファイル）", () => {
  it("頭からのパスとして読み、拡張子がなければ .cas を足す", () => {
    const { editor } = opened();
    editor.rename("util.cas", "  tools  ");
    expect(editor.getFiles()).toContain("tools.cas");
    expect(editor.getFiles()).not.toContain("util.cas");
    expect(editor.getSource("tools.cas")).toBe(program("UTIL"));
  });

  it("別のフォルダへ移せる。途中のフォルダがなければ作る", () => {
    const { editor } = opened();
    editor.rename("main.cas", "app/core/main.cas");
    expect(editor.getFiles()).toContain("app/core/main.cas");
    expect(editor.getFolders()).toEqual(expect.arrayContaining(["app", "app/core"]));
  });

  it("リンクの順と選んでいるファイルは、同じファイルを指したまま", () => {
    const { editor } = opened();
    editor.rename("main.cas", "app.cas");
    expect(editor.getLinkOrder()).toEqual(["app.cas", "kernel/boot.cas", "kernel/drivers/disk.cas"]);
    expect(editor.getSelected()).toBe("app.cas");
  });

  it("すぐにアセンブルとリンクをし直し、エラーとイメージのパスが変わる", () => {
    const { editor } = opened();
    editor.rename("main.cas", "app.cas");
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().programs[0]?.file).toBe("app.cas");
  });

  it("ほかのファイルかフォルダと同じパスなら知らせ、何も変えない", () => {
    const { editor, alert } = opened();
    editor.rename("util.cas", "main");
    expect(alert).toHaveBeenCalledWith(DUPLICATE);
    expect(editor.getFiles()).toContain("util.cas");
    expect(editor.isDirty()).toBe(false);
  });

  it("途中のフォルダにあたるところに同じパスのファイルがあれば知らせ、何も変えない（仮置き）", () => {
    const { editor, alert } = opened();
    editor.rename("util.cas", "main.cas/util.cas");
    expect(alert).toHaveBeenCalledWith(INVALID);
    expect(editor.getFiles()).toContain("util.cas");
  });

  it.each(["", "  ", "a//b.cas", "../x.cas", "./x.cas", "a\\b.cas", "/x.cas"])("使えない %j なら何も変えず、知らせもしない", (to) => {
    const { editor, alert, listener } = opened();
    editor.rename("util.cas", to);
    expect(editor.getFiles()).toContain("util.cas");
    expect(alert).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it("同じ名前なら何もしない", () => {
    const { editor, listener } = opened();
    editor.rename("util.cas", "util");
    expect(editor.isDirty()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("名前の変更（フォルダ）", () => {
  it("中のファイルとフォルダのパスもすべて変わり、リンクの順と選んでいるファイルも追う", () => {
    const { editor } = opened();
    editor.select("kernel/drivers/disk.cas");
    editor.rename("kernel", "os");
    expect(editor.getFiles()).toEqual(["os/drivers/disk.cas", "os/boot.cas", "main.cas", "util.cas"]);
    expect([...editor.getFolders()].sort()).toEqual(["lib", "os", "os/drivers"]);
    expect(editor.getLinkOrder()).toEqual(["main.cas", "os/boot.cas", "os/drivers/disk.cas"]);
    expect(editor.getSelected()).toBe("os/drivers/disk.cas");
    expect(editor.getSource("os/boot.cas")).toBe(program("BOOT"));
  });

  it("拡張子は足さない", () => {
    const { editor } = opened();
    editor.rename("lib", "library");
    expect(editor.getFolders()).toContain("library");
  });

  it("別のフォルダの中へ移せる", () => {
    const { editor } = opened();
    editor.rename("kernel/drivers", "lib/drivers");
    expect(editor.getFiles()).toContain("lib/drivers/disk.cas");
    expect(editor.getFolders()).not.toContain("kernel/drivers");
    expect(editor.getFolders()).toContain("kernel");
  });

  it("自分の中へ移すパスなら知らせ、何も変えない（仮置き）", () => {
    const { editor, alert } = opened();
    editor.rename("kernel", "kernel/inner");
    expect(alert).toHaveBeenCalledWith(INVALID);
    expect(editor.getFiles()).toContain("kernel/boot.cas");
  });

  it("ほかのファイルかフォルダと同じパスなら知らせ、何も変えない", () => {
    const { editor, alert } = opened();
    editor.rename("lib", "kernel");
    expect(alert).toHaveBeenCalledWith(DUPLICATE);
    expect(editor.getFolders()).toContain("lib");
  });

  it("同じパスのファイルがあっても同じく知らせる", () => {
    const { editor, alert } = opened();
    editor.newFolder();
    editor.rename("folder", "main.cas");
    expect(alert).toHaveBeenCalledWith(DUPLICATE);
    expect(editor.getFolders()).toContain("folder");
  });
});

describe("削除", () => {
  it("ファイルはいつも確かめてから消し、リンクの順からも外す", () => {
    const { editor, confirm } = opened();
    editor.remove("kernel/boot.cas");
    expect(confirm).toHaveBeenCalledWith("kernel/boot.cas を削除しますか？");
    expect(editor.getFiles()).not.toContain("kernel/boot.cas");
    expect(editor.getLinkOrder()).toEqual(["main.cas", "kernel/drivers/disk.cas"]);
  });

  it("保存していない変更がなくても確かめる", () => {
    const { editor, confirm } = opened();
    expect(editor.isDirty()).toBe(false);
    editor.remove("util.cas");
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it("キャンセルなら何も変えない", () => {
    const { editor, listener } = opened({ confirm: false });
    editor.remove("main.cas");
    expect(editor.getFiles()).toContain("main.cas");
    expect(listener).not.toHaveBeenCalled();
  });

  it("ファイルを入れたフォルダは、中のファイルを消しても残る", () => {
    const { editor } = opened();
    editor.remove("kernel/drivers/disk.cas");
    expect(editor.getFolders()).toContain("kernel/drivers");
  });

  it("フォルダは中のファイルの数を出して確かめ、中のファイルとフォルダごと消す", () => {
    const { editor, confirm } = opened();
    editor.remove("kernel");
    expect(confirm).toHaveBeenCalledWith("kernel と、中の 2 個のファイルを削除しますか？");
    expect(editor.getFiles()).toEqual(["main.cas", "util.cas"]);
    expect([...editor.getFolders()]).toEqual(["lib"]);
    expect(editor.getLinkOrder()).toEqual(["main.cas"]);
  });

  it("空のフォルダは「… を削除しますか？」", () => {
    const { editor, confirm } = opened();
    editor.remove("lib");
    expect(confirm).toHaveBeenCalledWith("lib を削除しますか？");
    expect(editor.getFolders()).not.toContain("lib");
  });

  it("選んでいるファイルを消したら、ツリーの並びでその次のファイルを選ぶ", () => {
    const { editor } = opened();
    editor.select("kernel/boot.cas");
    editor.remove("kernel/boot.cas");
    expect(editor.getSelected()).toBe("main.cas");
  });

  it("次がなければ前のファイルを選ぶ", () => {
    const { editor } = opened();
    editor.select("util.cas");
    editor.remove("util.cas");
    expect(editor.getSelected()).toBe("main.cas");
  });

  it("選んでいるファイルの入ったフォルダを消したら、ツリーの並びでその次のファイルを選ぶ", () => {
    const { editor } = opened();
    editor.select("kernel/drivers/disk.cas");
    editor.remove("kernel");
    expect(editor.getSelected()).toBe("main.cas");
  });

  it("ほかのファイルを消しても、選んでいるファイルは変えない", () => {
    const { editor } = opened();
    editor.remove("util.cas");
    expect(editor.getSelected()).toBe("main.cas");
  });

  it("最後のファイルを消したら、何も選ばない", () => {
    const { editor } = make();
    editor.remove("untitled.cas");
    expect(editor.getFiles()).toEqual([]);
    expect(editor.getSelected()).toBeUndefined();
  });

  it("すぐにアセンブルとリンクをし直す", () => {
    const { editor } = opened();
    editor.remove("kernel/boot.cas");
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().programs.map((p) => p.file)).toEqual(["main.cas", "kernel/drivers/disk.cas"]);
  });
});
