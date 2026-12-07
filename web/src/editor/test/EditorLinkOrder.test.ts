// EditorController のリンクの順（docs/design/basic/frontend.md 3.11 節）と、リンクしないファイルのエラー（3.4 節）。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEMBLE_DELAY_MS } from "#/editor/EditorController";
import { broken, make, program, zipOf } from "#/editor/test/editorHarness";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function opened(link = ["a.cas", "b.cas", "c.cas"]) {
  const h = make();
  h.editor.openProject(
    "p.zip",
    zipOf({
      files: ["a", "b", "c", "d"].map((n) => ({ path: `${n}.cas`, source: program(`P${n.toUpperCase()}`) })),
      folders: [],
      link,
    }),
  );
  h.listener.mockClear();
  return h;
}

describe("上へ、下へ", () => {
  it("1 つずつ動かし、すぐにその順でリンクし直す", () => {
    const { editor, listener } = opened();
    editor.moveUp("c.cas");
    expect(editor.getLinkOrder()).toEqual(["a.cas", "c.cas", "b.cas"]);
    editor.moveDown("a.cas");
    expect(editor.getLinkOrder()).toEqual(["c.cas", "a.cas", "b.cas"]);
    expect(editor.isBuildStale()).toBe(false);
    expect(editor.getBuild().programs.map((p) => p.file)).toEqual(["c.cas", "a.cas", "b.cas"]);
    expect(listener).toHaveBeenCalled();
  });

  it("先頭の上へと最後の下へは何もしない", () => {
    const { editor, listener } = opened();
    editor.moveUp("a.cas");
    editor.moveDown("c.cas");
    expect(editor.getLinkOrder()).toEqual(["a.cas", "b.cas", "c.cas"]);
    expect(editor.isDirty()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });

  it("リンクしないファイルには何もしない", () => {
    const { editor } = opened();
    editor.moveUp("d.cas");
    editor.moveDown("d.cas");
    expect(editor.getLinkOrder()).toEqual(["a.cas", "b.cas", "c.cas"]);
  });
});

describe("外す、加える", () => {
  it("外すとリンクの順から外し、ファイルは消さない", () => {
    const { editor } = opened();
    editor.unlink("b.cas");
    expect(editor.getLinkOrder()).toEqual(["a.cas", "c.cas"]);
    expect(editor.getFiles()).toContain("b.cas");
    expect(editor.getBuild().programs.map((p) => p.file)).toEqual(["a.cas", "c.cas"]);
  });

  it("加えるとリンクの順の最後に足す", () => {
    const { editor } = opened();
    editor.link("d.cas");
    expect(editor.getLinkOrder()).toEqual(["a.cas", "b.cas", "c.cas", "d.cas"]);
    expect(editor.getBuild().programs.map((p) => p.file)).toEqual(["a.cas", "b.cas", "c.cas", "d.cas"]);
  });

  it("もう入っているファイルとないファイルは加えない", () => {
    const { editor } = opened();
    editor.link("a.cas");
    editor.link("nothing.cas");
    editor.link("");
    expect(editor.getLinkOrder()).toEqual(["a.cas", "b.cas", "c.cas"]);
    expect(editor.isDirty()).toBe(false);
  });

  it("リンクの順が空なら、リンクの結果はエラーになる", () => {
    const { editor } = opened([]);
    expect(editor.getBuild().image).toBeNull();
    expect(editor.getBuild().errors.length).toBeGreaterThan(0);
  });
});

describe("リンクしないファイルのエラー（3.4 節）", () => {
  it("リンクしないファイルも 1 つずつアセンブルし、エラーを出す。リンクの結果には掛けない", () => {
    const h = make();
    h.editor.openProject(
      "p.zip",
      zipOf({
        files: [
          { path: "main.cas", source: program("MAIN") },
          { path: "x.cas", source: broken("X") },
        ],
        folders: [],
        link: ["main.cas"],
      }),
    );
    const unlinked = h.editor.getUnlinkedErrors();
    expect(unlinked.length).toBeGreaterThan(0);
    expect(unlinked.every((e) => e.file === "x.cas" && e.stage === "assemble")).toBe(true);
    expect(unlinked.some((e) => e.line === 2)).toBe(true);
    expect(h.editor.getBuild().image).not.toBeNull();
  });

  it("リンクの順に入れたファイルのエラーは、リンクの結果のほうに出る", () => {
    const h = make();
    h.editor.openProject(
      "p.zip",
      zipOf({
        files: [
          { path: "main.cas", source: program("MAIN") },
          { path: "x.cas", source: broken("X") },
        ],
        folders: [],
        link: ["main.cas"],
      }),
    );
    h.editor.link("x.cas");
    expect(h.editor.getUnlinkedErrors()).toEqual([]);
    expect(h.editor.getBuild().image).toBeNull();
    expect(h.editor.getBuild().errors.some((e) => e.file === "x.cas")).toBe(true);
  });

  it("並びはツリーの並び", () => {
    const h = make();
    h.editor.openProject(
      "p.zip",
      zipOf({
        files: [
          { path: "z.cas", source: broken("Z") },
          { path: "lib/y.cas", source: broken("Y") },
          { path: "a.cas", source: broken("A") },
        ],
        folders: [],
        link: [],
      }),
    );
    const files = h.editor.getUnlinkedErrors().map((e) => e.file);
    expect([...new Set(files)]).toEqual(["lib/y.cas", "a.cas", "z.cas"]);
  });

  it("書き換えたら、間が空いてからアセンブルし直す", () => {
    const { editor } = opened();
    editor.setSource("d.cas", broken("PD"));
    expect(editor.getUnlinkedErrors()).toEqual([]);
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getUnlinkedErrors().length).toBeGreaterThan(0);
    editor.setSource("d.cas", program("PD"));
    vi.advanceTimersByTime(ASSEMBLE_DELAY_MS);
    expect(editor.getUnlinkedErrors()).toEqual([]);
  });

  it("名前を変えたら、エラーのパスも変わる", () => {
    const h = make();
    h.editor.openProject("p.zip", zipOf({ files: [{ path: "x.cas", source: broken("X") }], folders: [], link: [] }));
    h.editor.rename("x.cas", "y.cas");
    expect(h.editor.getUnlinkedErrors().every((e) => e.file === "y.cas")).toBe(true);
  });

  it("消したら、そのファイルのエラーもなくなる", () => {
    const h = make();
    h.editor.openProject("p.zip", zipOf({ files: [{ path: "x.cas", source: broken("X") }], folders: [], link: [] }));
    h.editor.remove("x.cas");
    expect(h.editor.getUnlinkedErrors()).toEqual([]);
  });
});
