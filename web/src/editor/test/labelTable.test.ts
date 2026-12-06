// ラベルの表の行（docs/design/basic/frontend.md 3.6 節）。
import { describe, expect, it } from "vitest";
import { ENTRY_NOTE, labelRows } from "#/editor/labelTable";

const label = (name: string, address: number, line: number, program = "MAIN") => ({ program, name, address, file: "main.cas", line });

describe("labelRows", () => {
  it("番地は 4 桁の 16 進（大文字）にする", () => {
    const rows = labelRows([label("A", 0x0a, 3), label("B", 0xfffe, 4)]);
    expect(rows.map((r) => r.address)).toEqual(["000A", "FFFE"]);
  });

  it("名前と行をそのまま出す", () => {
    const [row] = labelRows([label("LOOP", 0x20, 8)]);
    expect(row).toMatchObject({ name: "LOOP", line: 8 });
  });

  it("入口名（name が program と同じ）だけに補足を付ける", () => {
    expect(ENTRY_NOTE).toBe("入口名。実行開始");
    const rows = labelRows([label("TICK", 0x10, 2, "TICK"), label("BOOT", 0x10, 5, "TICK")]);
    expect(rows.map((r) => r.note)).toEqual([ENTRY_NOTE, ""]);
  });

  it("並びは渡した順（番地の順）のまま", () => {
    const rows = labelRows([label("X", 1, 9), label("Y", 2, 3), label("Z", 3, 6)]);
    expect(rows.map((r) => r.name)).toEqual(["X", "Y", "Z"]);
  });

  it("空なら空", () => {
    expect(labelRows([])).toEqual([]);
  });
});
