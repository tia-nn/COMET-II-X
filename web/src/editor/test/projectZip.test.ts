// プロジェクトの zip（docs/design/basic/frontend.md 3.3 節の「新規、開く、保存」）。
// 作る zip は fflate で直に作り、読んだ zip も fflate で直に解いて確かめる。
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readProjectZip, writeProjectZip } from "#/editor/projectZip";

function zip(entries: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, strToU8(v)])));
}

function projectJson(link: unknown, format: unknown = "comet2x-project"): string {
  return JSON.stringify({ format, version: 1, link });
}

describe("保存（zip にする）", () => {
  const written = unzipSync(
    writeProjectZip({
      files: [
        { path: "kernel/boot.cas", source: "BOOT START\n RET\n END\n" },
        { path: "main.cas", source: "日本語のコメント" },
      ],
      folders: ["kernel", "empty", "empty/inner", "lib"],
      link: ["main.cas", "kernel/boot.cas"],
    }),
  );

  it("すべてのファイルを、パスと中身（UTF-8）のまま入れる", () => {
    expect(strFromU8(written["kernel/boot.cas"] ?? new Uint8Array())).toBe("BOOT START\n RET\n END\n");
    expect(strFromU8(written["main.cas"] ?? new Uint8Array())).toBe("日本語のコメント");
  });

  it("頭の project.json にリンクの順を書く", () => {
    const json = JSON.parse(strFromU8(written["project.json"] ?? new Uint8Array()));
    expect(json).toEqual({ format: "comet2x-project", version: 1, link: ["main.cas", "kernel/boot.cas"] });
  });

  it("空のフォルダの項目を入れる", () => {
    expect(written["empty/inner/"]).toBeDefined();
    expect(written["lib/"]).toBeDefined();
  });

  it("書いたものを読むと、同じプロジェクトに戻る", () => {
    const project = {
      files: [
        { path: "kernel/boot.cas", source: "a" },
        { path: "main.cas", source: "b" },
      ],
      folders: ["kernel", "lib", "lib/x"],
      link: ["main.cas"],
    };
    const read = readProjectZip(writeProjectZip(project));
    expect([...read.files].sort((a, b) => (a.path < b.path ? -1 : 1))).toEqual(project.files);
    expect([...read.folders].sort()).toEqual(project.folders);
    expect(read.link).toEqual(["main.cas"]);
    expect(read.skipped).toBe(0);
  });
});

describe("開く（zip を読む）", () => {
  it(".cas のファイルを読み、ファイルを入れたフォルダとフォルダの項目をフォルダにする", () => {
    const read = readProjectZip(zip({ "a/b/c.cas": "x", "d/": "", "main.cas": "y" }));
    expect([...read.files.map((f) => f.path)].sort()).toEqual(["a/b/c.cas", "main.cas"]);
    expect([...read.folders].sort()).toEqual(["a", "a/b", "d"]);
  });

  it(".cas でないファイルは読まずに数える。project.json とフォルダの項目は数えない", () => {
    const read = readProjectZip(zip({ "main.cas": "", "README.md": "", "notes/todo.txt": "", "notes/": "", "project.json": projectJson([]) }));
    expect(read.files.map((f) => f.path)).toEqual(["main.cas"]);
    expect(read.skipped).toBe(2);
  });

  it("リンクの順を project.json から読む", () => {
    const read = readProjectZip(zip({ "a.cas": "", "b.cas": "", "c.cas": "", "project.json": projectJson(["c.cas", "a.cas"]) }));
    expect(read.link).toEqual(["c.cas", "a.cas"]);
  });

  it("project.json に書いてあっても zip にないファイルは、リンクの順から落とす", () => {
    const read = readProjectZip(zip({ "a.cas": "", "project.json": projectJson(["gone.cas", "a.cas"]) }));
    expect(read.link).toEqual(["a.cas"]);
  });

  it.each([
    ["ない", undefined],
    ["JSON でない", "{"],
    ["format が違う", projectJson(["a.cas"], "other")],
    ["link が配列でない", projectJson("a.cas")],
  ])("project.json が%sときは、すべての .cas のファイルをパスの順に", (_, json) => {
    const entries: Record<string, string> = { "b.cas": "", "a/z.cas": "", "a.cas": "" };
    if (json !== undefined) entries["project.json"] = json;
    expect(readProjectZip(zip(entries)).link).toEqual(["a.cas", "a/z.cas", "b.cas"]);
  });

  it("すべての項目が 1 つのフォルダの下にあり、頭に project.json がなければ、そのフォルダを外す", () => {
    const read = readProjectZip(zip({ "proj/": "", "proj/main.cas": "m", "proj/lib/x.cas": "x", "proj/project.json": projectJson(["lib/x.cas"]) }));
    expect([...read.files.map((f) => f.path)].sort()).toEqual(["lib/x.cas", "main.cas"]);
    expect(read.folders).toEqual(["lib"]);
    // 外した後は、フォルダの中の project.json を頭のものとして読む
    expect(read.link).toEqual(["lib/x.cas"]);
  });

  it("頭に project.json があれば、1 つのフォルダの下にあっても外さない", () => {
    const read = readProjectZip(zip({ "project.json": projectJson([]), "proj/main.cas": "" }));
    expect(read.files.map((f) => f.path)).toEqual(["proj/main.cas"]);
  });

  it("中身を UTF-8 の文字として読む", () => {
    const read = readProjectZip(zip({ "main.cas": "; 日本語" }));
    expect(read.files[0]?.source).toBe("; 日本語");
  });

  it("zip として読めなければ例外を投げる", () => {
    expect(() => readProjectZip(strToU8("not a zip"))).toThrow();
  });
});
