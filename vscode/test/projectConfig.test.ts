import { describe, expect, it } from "vitest";
import { parseAndValidateProjectConfig, validateRelativeLinkPath } from "#/analysis/projectConfig";

describe("validateRelativeLinkPath", () => {
  it("正常な相対パスを受け付ける", () => {
    expect(validateRelativeLinkPath("main.cas")).toBeUndefined();
    expect(validateRelativeLinkPath("kernel/boot.cas")).toBeUndefined();
  });

  it("不正なパスを拒否する", () => {
    expect(validateRelativeLinkPath("")).toBeDefined();
    expect(validateRelativeLinkPath("/abs.cas")).toBeDefined();
    expect(validateRelativeLinkPath("dir\\file.cas")).toBeDefined();
    expect(validateRelativeLinkPath("../escape.cas")).toBeDefined();
    expect(validateRelativeLinkPath("./cur.cas")).toBeDefined();
    expect(validateRelativeLinkPath("a//b.cas")).toBeDefined();
  });
});

describe("parseAndValidateProjectConfig", () => {
  it("正常な project.json を受け付ける", () => {
    const json = JSON.stringify(
      {
        format: "comet2x-project",
        version: 1,
        link: ["kernel/boot.cas", "app.cas"],
      },
      null,
      2,
    );
    const res = parseAndValidateProjectConfig(json, () => "file");
    expect(res.ok).toBe(true);
    expect(res.link).toEqual(["kernel/boot.cas", "app.cas"]);
  });

  it("JSON 構文エラーを報告する", () => {
    const res = parseAndValidateProjectConfig("{ invalid", () => "file");
    expect(res.ok).toBe(false);
    expect(res.diagnostics).toHaveLength(1);
    expect(res.diagnostics[0]?.line).toBe(0);
  });

  it("format, version, link の型・値誤りを報告する", () => {
    const json = JSON.stringify({ format: "other", version: 2, link: [123] }, null, 2);
    const res = parseAndValidateProjectConfig(json, () => "file");
    expect(res.ok).toBe(false);
    expect(res.diagnostics.length).toBeGreaterThanOrEqual(3);
  });

  it("存在しないファイルやディレクトリに対してエラーを報告する", () => {
    const json = JSON.stringify(
      {
        format: "comet2x-project",
        version: 1,
        link: ["missing.cas", "dir"],
      },
      null,
      2,
    );
    const res = parseAndValidateProjectConfig(json, (p) => (p === "dir" ? "dir" : "missing"));
    expect(res.ok).toBe(false);
    expect(res.diagnostics).toHaveLength(2);
    expect(res.diagnostics[0]?.line).toBe(4);
    expect(res.diagnostics[1]?.line).toBe(5);
  });
});
