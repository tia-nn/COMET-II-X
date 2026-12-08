import * as fs from "node:fs";
import * as path from "node:path";
import { Casl2x, Machine } from "@core/comet2x.mjs";
import { describe, expect, it } from "vitest";
import { buildProjectSnapshot, buildSingleFileSnapshot } from "#/analysis/workspaceIndex";
import { getCompletions } from "#/features/completion";
import { getHover } from "#/features/hover";
import { getDefinition, getDocumentSymbols, getReferences } from "#/features/navigation";

const samplesDir = path.resolve(__dirname, "../../samples");

describe("Casl2x 実サンプル・プロジェクト結合テスト", () => {
  it("サンプル 08_display_abc.cas と 10_mul_div.cas がエラー 0 でアセンブルできる", () => {
    for (const name of ["08_display_abc.cas", "10_mul_div.cas"]) {
      const text = fs.readFileSync(path.join(samplesDir, name), "utf8");
      const snap = buildSingleFileSnapshot({ name, text });
      const diags = snap.diagnosticsByFile.get(name) ?? [];
      expect(diags).toEqual([]);

      const syms = getDocumentSymbols(snap, name);
      expect(syms.length).toBeGreaterThan(0);
    }
  });

  it("10_mul_div.cas でマクロ呼び出しの定義移動・参照検索・ホバーが動作する", () => {
    const text = fs.readFileSync(path.join(samplesDir, "10_mul_div.cas"), "utf8");
    const snap = buildSingleFileSnapshot({ name: "10_mul_div.cas", text });
    const lines = text.split(/\r?\n/);
    const callLine = lines.findIndex((l) => l.includes("MUL   GR7,=128"));
    expect(callLine).toBeGreaterThan(0);
    const col = lines[callLine].indexOf("MUL");

    // 定義へ移動 -> MUL MACRO 行
    const def = getDefinition(snap, "10_mul_div.cas", { line: callLine, character: col + 1 });
    expect(def).not.toBeNull();
    expect(lines[def?.range.start.line ?? -1]).toContain("MUL     MACRO");

    // ホバー -> MUL マクロ情報
    const hov = getHover(snap, "10_mul_div.cas", { line: callLine, character: col + 1 });
    expect(hov?.markdown).toContain("MUL");
    expect(hov?.markdown).toContain("&DST");

    // 参照検索 -> 定義 + 複数呼び出し
    const refs = getReferences(snap, "10_mul_div.cas", { line: callLine, character: col + 1 }, true);
    expect(refs.length).toBeGreaterThanOrEqual(3);
  });

  it("複数ファイルプロジェクトでリンク後の番地ホバー・クロスファイル移動・リンクエラー診断が動作する", () => {
    const files: Record<string, string> = {
      "kernel/boot.cas": [
        "BOOT    START ENTRY",
        "        DS    16",
        "ENTRY   LAD   GR1,MSG",
        "        CALL  PUTS",
        "        HLT",
        "MSG     DC    'OK'",
        "        END",
      ].join("\n"),
      "kernel/io.cas": ["IO      START", "        GLOBAL PUTS", "PUTS    RET", "        END"].join("\n"),
    };

    const snap = buildProjectSnapshot({
      configText: JSON.stringify({
        format: "comet2x-project",
        version: 1,
        link: ["kernel/boot.cas", "kernel/io.cas"],
      }),
      checkFile: (p) => (p in files ? "file" : "missing"),
      readFile: (p) => files[p] ?? "",
    });

    expect(snap.diagnosticsByFile.size).toBe(0);
    expect(snap.linkedPrograms).toHaveLength(2);

    // CALL PUTS のホバーにリンク後の解決番地が含まれる
    const hov = getHover(snap, "kernel/boot.cas", { line: 3, character: 15 });
    expect(hov?.markdown).toContain("PUTS");
    expect(hov?.markdown).toContain("GLOBAL 公開ラベル");
    expect(hov?.markdown).toContain("#0017");

    // 未定義シンボルを追加すると [リンク] プレフィックス付きの診断が出る
    const brokenSnap = buildProjectSnapshot({
      configText: JSON.stringify({
        format: "comet2x-project",
        version: 1,
        link: ["kernel/boot.cas", "kernel/io.cas"],
      }),
      checkFile: (p) => (p in files ? "file" : "missing"),
      readFile: (p) => (p === "kernel/boot.cas" ? files[p].replace("CALL  PUTS", "CALL  MISSING") : (files[p] ?? "")),
    });
    const bootDiags = brokenSnap.diagnosticsByFile.get("kernel/boot.cas") ?? [];
    expect(bootDiags).toHaveLength(1);
    expect(bootDiags[0]?.message.startsWith("[リンク] ")).toBe(true);

    // 補完候補に他ファイルの公開名が出る
    const comp = getCompletions(snap, "kernel/boot.cas", { line: 3, character: 14 });
    expect(comp.some((c) => c.label === "PUTS")).toBe(true);
    expect(comp.some((c) => c.label === "IO")).toBe(true);
  });

  it("samples/11_multi_file がビルド・実行でき、言語機能が期待どおりに動く", () => {
    const projectDir = path.join(samplesDir, "11_multi_file");
    const configText = fs.readFileSync(path.join(projectDir, "project.json"), "utf8");
    const readFile = (relPath: string): string => fs.readFileSync(path.join(projectDir, ...relPath.split("/")), "utf8");
    const checkFile = (relPath: string): "file" | "dir" | "missing" => {
      try {
        const stat = fs.statSync(path.join(projectDir, ...relPath.split("/")));
        return stat.isFile() ? "file" : stat.isDirectory() ? "dir" : "missing";
      } catch {
        return "missing";
      }
    };

    const snap = buildProjectSnapshot({ configText, checkFile, readFile });
    expect(snap.diagnosticsByFile.size).toBe(0);
    expect(snap.linkedPrograms.map((p) => p.name)).toEqual(["MAIN", "DISP", "NUM"]);

    // Casl2x.build と Machine で実際に実行しディスプレイ出力を検証する
    const buildRes = Casl2x.build(snap.linkFiles.map((name) => ({ name, text: readFile(name) })));
    expect(buildRes.errors).toEqual([]);
    expect(buildRes.image).not.toBeNull();

    const machine = new Machine();
    machine.loadImage(buildRes.image ?? "");
    machine.reset();
    machine.run(10000);
    expect(machine.isHalted()).toBe(true);
    expect(machine.getHaltReason()).toBe(1);
    expect(machine.getExitCode()).toBe(0);

    const readDisplayLine = (row: number, len: number): string => {
      const base = 0xe000 + row * 128;
      let out = "";
      for (let col = 0; col < len; col++) {
        out += String.fromCharCode(machine.peekMemory(base + col) & 0xff);
      }
      return out;
    };
    expect(readDisplayLine(0, 28)).toBe("COMET II/X MULTI-FILE SAMPLE");
    expect(readDisplayLine(1, 28)).toBe("============================");
    expect(readDisplayLine(3, 11)).toBe("SP  = #E000");
    expect(readDisplayLine(4, 11)).toBe("VTB = #0000");
    expect(readDisplayLine(6, 26)).toBe("SUM 1..100 = 05050 (#13BA)");

    // main.cas の CALL TOHEX -> lib/number.cas へのクロスファイル移動と番地ホバー
    const mainLines = readFile("main.cas").split(/\r?\n/);
    const tohexLine = mainLines.findIndex((l) => l.includes("CALL  TOHEX"));
    expect(tohexLine).toBeGreaterThan(0);
    const tohexCol = mainLines[tohexLine].indexOf("TOHEX");
    const defTohex = getDefinition(snap, "main.cas", { line: tohexLine, character: tohexCol + 1 });
    expect(defTohex?.file).toBe("lib/number.cas");

    const hovTohex = getHover(snap, "main.cas", { line: tohexLine, character: tohexCol + 1 });
    expect(hovTohex?.markdown).toContain("GLOBAL 公開ラベル");
    expect(hovTohex?.markdown).toContain("解決番地");

    // main.cas 内のローカルラベル LOOP への参照検索に他ファイルの LOOP が混ざらない
    const loopDefLine = mainLines.findIndex((l) => l.startsWith("LOOP "));
    expect(loopDefLine).toBeGreaterThan(0);
    const loopRefs = getReferences(snap, "main.cas", { line: loopDefLine, character: 1 }, true);
    expect(loopRefs.every((r) => r.file === "main.cas")).toBe(true);
    expect(loopRefs).toHaveLength(2);
  });
});
