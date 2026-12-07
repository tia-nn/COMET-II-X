// ラベルの表の行（docs/design/basic/frontend.md 3.6 節）。
import { describe, expect, it } from "vitest";
import type { Casl2xLabel, Casl2xProgram } from "#/core/index";
import { ENTRY_NOTE, GLOBAL_NOTE, labelGroups, OTHER_ENTRY_NOTE } from "#/editor/labelTable";

const program = (name: string, file: string, base: number): Casl2xProgram => ({ name, file, line: 1, base, size: 16, entry: base });

const label = (program: string, name: string, address: number, line: number, kind: Casl2xLabel["kind"] = "local", file = "main.cas"): Casl2xLabel => ({
  program,
  name,
  address,
  file,
  line,
  kind,
});

describe("labelGroups", () => {
  it("番地は 4 桁の 16 進（大文字）にする", () => {
    const [g] = labelGroups([program("MAIN", "main.cas", 0)], [label("MAIN", "A", 0x0a, 3), label("MAIN", "B", 0xfffe, 4)]);
    expect(g?.rows.map((r) => r.address)).toEqual(["000A", "FFFE"]);
  });

  it("名前と、定義したファイルと行をそのまま出す（行を押したらそのファイルのその行へ移るため）", () => {
    const [g] = labelGroups([program("LIB", "lib/loop.cas", 0)], [label("LIB", "LOOP", 0x20, 8, "local", "lib/loop.cas")]);
    expect(g?.rows[0]).toMatchObject({ name: "LOOP", file: "lib/loop.cas", line: 8 });
  });

  it("プログラムごとにまとめ、入口名とファイルのパスを見出しにする。並びは programs の順（リンクの順）", () => {
    const groups = labelGroups(
      [program("BOOT", "kernel/boot.cas", 0), program("PUTC", "lib/putc.cas", 0x38), program("TICK", "user/tick.cas", 0x40)],
      [
        label("BOOT", "BOOT", 0x10, 1, "entry", "kernel/boot.cas"),
        label("PUTC", "PUTC", 0x38, 1, "entry", "lib/putc.cas"),
        label("TICK", "TICK", 0x40, 1, "entry", "user/tick.cas"),
      ],
    );
    expect(groups.map((g) => [g.program, g.file])).toEqual([
      ["BOOT", "kernel/boot.cas"],
      ["PUTC", "lib/putc.cas"],
      ["TICK", "user/tick.cas"],
    ]);
  });

  it("それぞれのラベルは、program が同じまとまりに入る", () => {
    const groups = labelGroups(
      [program("A", "a.cas", 0), program("B", "b.cas", 0x20)],
      [label("A", "A", 0x10, 1, "entry"), label("A", "X", 0x12, 3), label("B", "B", 0x20, 1, "entry"), label("B", "Y", 0x22, 4)],
    );
    expect(groups.map((g) => g.rows.map((r) => r.name))).toEqual([
      ["A", "X"],
      ["B", "Y"],
    ]);
  });

  it("1 つのファイルに 2 つのプログラムがあれば、まとまりも 2 つ", () => {
    const groups = labelGroups(
      [program("P", "two.cas", 0), program("Q", "two.cas", 0x20)],
      [label("P", "P", 0x10, 1, "entry"), label("Q", "Q", 0x20, 9, "entry")],
    );
    expect(groups.map((g) => [g.program, g.file])).toEqual([
      ["P", "two.cas"],
      ["Q", "two.cas"],
    ]);
  });

  it("まとまりの中は番地の順。同じ番地なら入口名を先にする", () => {
    const [g] = labelGroups(
      [program("TICK", "tick.cas", 0)],
      [label("TICK", "LOOP", 0x20, 8), label("TICK", "BOOT", 0x10, 5), label("TICK", "TICK", 0x10, 2, "entry"), label("TICK", "OFF", 0x36, 20)],
    );
    expect(g?.rows.map((r) => r.name)).toEqual(["TICK", "BOOT", "LOOP", "OFF"]);
  });

  it("補足: 最初のプログラムの入口名は「入口名。実行開始」、ほかの入口名は「入口名」、GLOBAL は「公開」、ほかは空", () => {
    expect(ENTRY_NOTE).toBe("入口名。実行開始");
    expect(OTHER_ENTRY_NOTE).toBe("入口名");
    expect(GLOBAL_NOTE).toBe("公開");
    const groups = labelGroups(
      [program("A", "a.cas", 0), program("B", "b.cas", 0x20)],
      [
        label("A", "A", 0x10, 1, "entry"),
        label("A", "X", 0x11, 2, "global"),
        label("A", "Y", 0x12, 3),
        label("B", "B", 0x20, 1, "entry"),
        label("B", "Z", 0x21, 2, "global"),
      ],
    );
    expect(groups.map((g) => g.rows.map((r) => r.note))).toEqual([
      [ENTRY_NOTE, GLOBAL_NOTE, ""],
      [OTHER_ENTRY_NOTE, GLOBAL_NOTE],
    ]);
  });

  it("プログラムがなければ空", () => {
    expect(labelGroups([], [])).toEqual([]);
  });
});
