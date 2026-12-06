// TraceBuffer（docs/design/detail/frontend.md 3.6 節）: 最新の N 行を、受け取った文字列のまま持つ。
import { describe, expect, it } from "vitest";
import { TraceBuffer } from "#/sim/TraceBuffer";

function contents(buffer: TraceBuffer): (string | undefined)[] {
  return Array.from({ length: buffer.length }, (_, i) => buffer.at(i));
}

describe("TraceBuffer", () => {
  it("はじめは空", () => {
    const buffer = new TraceBuffer(3);
    expect(buffer.length).toBe(0);
    expect(buffer.at(0)).toBeUndefined();
  });

  it("足した順に、0 がいちばん古い行として読める", () => {
    const buffer = new TraceBuffer(3);
    buffer.push("a");
    buffer.push("b");
    expect(buffer.length).toBe(2);
    expect(contents(buffer)).toEqual(["a", "b"]);
  });

  it("ちょうどいっぱいまでは捨てない", () => {
    const buffer = new TraceBuffer(3);
    for (const s of ["a", "b", "c"]) buffer.push(s);
    expect(contents(buffer)).toEqual(["a", "b", "c"]);
  });

  it("いっぱいになったら、いちばん古い行を捨てて最新の N 行を持つ", () => {
    const buffer = new TraceBuffer(3);
    for (const s of ["a", "b", "c", "d", "e"]) buffer.push(s);
    expect(buffer.length).toBe(3);
    expect(contents(buffer)).toEqual(["c", "d", "e"]);
  });

  it("何周しても順は保たれる", () => {
    const buffer = new TraceBuffer(4);
    for (let i = 0; i < 23; i++) buffer.push(String(i));
    expect(contents(buffer)).toEqual(["19", "20", "21", "22"]);
  });

  it("N が 1 でも動く", () => {
    const buffer = new TraceBuffer(1);
    buffer.push("a");
    buffer.push("b");
    expect(contents(buffer)).toEqual(["b"]);
  });

  it("範囲の外は undefined", () => {
    const buffer = new TraceBuffer(3);
    for (const s of ["a", "b", "c", "d"]) buffer.push(s);
    expect(buffer.at(-1)).toBeUndefined();
    expect(buffer.at(3)).toBeUndefined();
  });

  it("clear で空になり、また足せる", () => {
    const buffer = new TraceBuffer(2);
    for (const s of ["a", "b", "c"]) buffer.push(s);
    buffer.clear();
    expect(buffer.length).toBe(0);
    expect(buffer.at(0)).toBeUndefined();
    buffer.push("x");
    buffer.push("y");
    buffer.push("z");
    expect(contents(buffer)).toEqual(["y", "z"]);
  });
});
