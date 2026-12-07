// プロジェクトのパスの直し方（docs/design/basic/frontend.md 3.3 節の名前の決まり、3.10 節の名前と並び）。
import { describe, expect, it } from "vitest";
import { ancestorsOf, isInside, joinPath, movePath, normalizeFilePath, normalizeFolderPath, parentOf, treeOrder, uniquePath } from "#/editor/projectPath";

describe("ファイルの名前", () => {
  it("前後の空白を落とす", () => {
    expect(normalizeFilePath("  main.cas  ")).toBe("main.cas");
  });

  it("/ で区切ったパスとして読む", () => {
    expect(normalizeFilePath("kernel/boot.cas")).toBe("kernel/boot.cas");
    expect(normalizeFilePath("a/b/c/d.cas")).toBe("a/b/c/d.cas");
  });

  it("最後の 1 つに拡張子がなければ .cas を足す", () => {
    expect(normalizeFilePath("main")).toBe("main.cas");
    expect(normalizeFilePath("kernel/boot")).toBe("kernel/boot.cas");
  });

  it("2 文字目より後の . は拡張子とみなし、足さない", () => {
    expect(normalizeFilePath("main.asm")).toBe("main.asm");
    expect(normalizeFilePath("a.b")).toBe("a.b");
  });

  it("先頭の . だけでは拡張子とみなさない", () => {
    expect(normalizeFilePath(".cas")).toBe(".cas.cas");
  });

  it("途中のフォルダの名前の . は拡張子に数えない", () => {
    expect(normalizeFilePath("v1.0/main")).toBe("v1.0/main.cas");
  });

  it.each(["", "   ", "/main.cas", "main.cas/", "a//b.cas", "./main.cas", "a/../b.cas", "..", "a\\b.cas"])("使えない %j は undefined", (input) => {
    expect(normalizeFilePath(input)).toBeUndefined();
  });
});

describe("フォルダの名前", () => {
  it("前後の空白を落とし、拡張子は足さない", () => {
    expect(normalizeFolderPath("  kernel ")).toBe("kernel");
    expect(normalizeFolderPath("kernel/drivers")).toBe("kernel/drivers");
  });

  it.each(["", " ", "/a", "a/", "a//b", ".", "a/..", "a\\b"])("使えない %j は undefined", (input) => {
    expect(normalizeFolderPath(input)).toBeUndefined();
  });
});

describe("パスの組み立て", () => {
  it("入っているフォルダ。頭なら空", () => {
    expect(parentOf("kernel/a/b.cas")).toBe("kernel/a");
    expect(parentOf("main.cas")).toBe("");
  });

  it("フォルダと名前をつなぐ。頭なら名前だけ", () => {
    expect(joinPath("kernel", "boot.cas")).toBe("kernel/boot.cas");
    expect(joinPath("", "boot.cas")).toBe("boot.cas");
  });

  it("入っているフォルダを外側から並べる", () => {
    expect(ancestorsOf("kernel/a/b.cas")).toEqual(["kernel", "kernel/a"]);
    expect(ancestorsOf("main.cas")).toEqual([]);
  });

  it("どの段でもフォルダの中にあるか。名前の頭が同じだけのものは中ではない", () => {
    expect(isInside("kernel/a/b.cas", "kernel")).toBe(true);
    expect(isInside("kernel/a", "kernel")).toBe(true);
    expect(isInside("kernel", "kernel")).toBe(false);
    expect(isInside("kernel2/a.cas", "kernel")).toBe(false);
  });

  it("フォルダの中のパスを移す。中になければそのまま", () => {
    expect(movePath("kernel/a/b.cas", "kernel", "os")).toBe("os/a/b.cas");
    expect(movePath("kernel/a/b.cas", "kernel/a", "lib")).toBe("lib/b.cas");
    expect(movePath("kernel", "kernel", "os")).toBe("os");
    expect(movePath("kernel2/a.cas", "kernel", "os")).toBe("kernel2/a.cas");
  });
});

describe("重ならない名前（3.10 節。仮置き）", () => {
  it("なければそのまま、あれば -2、-3 …", () => {
    const taken = new Set<string>();
    expect(uniquePath("", "untitled", ".cas", (p) => taken.has(p))).toBe("untitled.cas");
    taken.add("untitled.cas");
    expect(uniquePath("", "untitled", ".cas", (p) => taken.has(p))).toBe("untitled-2.cas");
    taken.add("untitled-2.cas");
    expect(uniquePath("", "untitled", ".cas", (p) => taken.has(p))).toBe("untitled-3.cas");
  });

  it("フォルダの中に作り、拡張子なし（フォルダ）でも同じ", () => {
    const taken = new Set(["kernel/folder"]);
    expect(uniquePath("kernel", "folder", "", (p) => taken.has(p))).toBe("kernel/folder-2");
  });
});

describe("ツリーの並び（3.10 節）", () => {
  it("フォルダごとに、フォルダを先に、ファイルを後に、それぞれ名前の順", () => {
    const files = ["main.cas", "lib/z.cas", "a.cas", "kernel/boot.cas", "kernel/drivers/disk.cas", "kernel/a.cas", "lib/b.cas"];
    expect(treeOrder(files)).toEqual(["kernel/drivers/disk.cas", "kernel/a.cas", "kernel/boot.cas", "lib/b.cas", "lib/z.cas", "a.cas", "main.cas"]);
  });

  it("名前の順は UTF-16 の符号の順（大文字が先）", () => {
    expect(treeOrder(["b.cas", "B.cas", "a.cas"])).toEqual(["B.cas", "a.cas", "b.cas"]);
  });
});
