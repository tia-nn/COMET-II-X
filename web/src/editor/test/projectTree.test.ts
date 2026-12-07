// ファイルのツリーの行（docs/design/basic/frontend.md 3.10 節）と、名前の変更の欄で初めに選ぶ範囲（3.10 節）。
import { describe, expect, it } from "vitest";
import { renameSelection, treeRows } from "#/editor/projectTree";

const FILES = ["main.cas", "kernel/boot.cas", "kernel/drivers/disk.cas", "a.cas", "lib/z.cas"];
const FOLDERS = ["kernel", "kernel/drivers", "lib", "empty"];

/** 行を「段 種類 名前」の文字列にして比べやすくする。 */
function lines(rows: ReturnType<typeof treeRows>) {
  return rows.map((r) => `${r.depth} ${r.kind === "folder" ? (r.expanded ? "v" : ">") : "-"} ${r.name}`);
}

describe("並び", () => {
  it("フォルダごとに、フォルダを先に、ファイルを後に、それぞれ名前の順。初めはすべて開く", () => {
    expect(lines(treeRows(FILES, FOLDERS, new Set()))).toEqual([
      "0 v empty",
      "0 v kernel",
      "1 v drivers",
      "2 - disk.cas",
      "1 - boot.cas",
      "0 v lib",
      "1 - z.cas",
      "0 - a.cas",
      "0 - main.cas",
    ]);
  });

  it("行はプロジェクトの頭からのパスを持つ", () => {
    const rows = treeRows(FILES, FOLDERS, new Set());
    expect(rows.find((r) => r.name === "disk.cas")?.path).toBe("kernel/drivers/disk.cas");
    expect(rows.find((r) => r.name === "drivers")?.path).toBe("kernel/drivers");
  });

  it("名前の順は UTF-16 の符号の順（大文字が先）", () => {
    expect(lines(treeRows(["b.cas", "B.cas", "a.cas"], [], new Set()))).toEqual(["0 - B.cas", "0 - a.cas", "0 - b.cas"]);
  });

  it("フォルダの一覧になくても、ファイルを入れたフォルダは出す", () => {
    expect(lines(treeRows(["x/y/z.cas"], [], new Set()))).toEqual(["0 v x", "1 v y", "2 - z.cas"]);
  });

  it("フォルダの一覧になくても、フォルダを入れたフォルダは出す", () => {
    expect(lines(treeRows([], ["a/b"], new Set()))).toEqual(["0 v a", "1 v b"]);
  });

  it("空のプロジェクトは行なし", () => {
    expect(treeRows([], [], new Set())).toEqual([]);
  });
});

describe("開閉", () => {
  it("閉じたフォルダの行は出し、中の行は出さない", () => {
    expect(lines(treeRows(FILES, FOLDERS, new Set(["kernel"])))).toEqual(["0 v empty", "0 > kernel", "0 v lib", "1 - z.cas", "0 - a.cas", "0 - main.cas"]);
  });

  it("中のフォルダだけを閉じられる", () => {
    expect(lines(treeRows(FILES, FOLDERS, new Set(["kernel/drivers"]))).slice(1, 5)).toEqual(["0 v kernel", "1 > drivers", "1 - boot.cas", "0 v lib"]);
  });
});

describe("名前の変更の欄で初めに選ぶ範囲", () => {
  it("ファイルは拡張子の前まで（パス全体の頭から）", () => {
    expect(renameSelection("kernel/boot.cas", "file")).toEqual([0, "kernel/boot".length]);
    expect(renameSelection("a.b.cas", "file")).toEqual([0, "a.b".length]);
  });

  it("拡張子がなければ全体。先頭の . は拡張子に数えない", () => {
    expect(renameSelection("lib/README", "file")).toEqual([0, "lib/README".length]);
    expect(renameSelection(".cas", "file")).toEqual([0, 4]);
  });

  it("フォルダは全体。名前の . も拡張子に数えない", () => {
    expect(renameSelection("v1.0", "folder")).toEqual([0, 4]);
  });
});
