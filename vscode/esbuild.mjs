import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const dir = path.dirname(fileURLToPath(import.meta.url));

await build({
  entryPoints: [path.resolve(dir, "src/extension.ts")],
  outfile: path.resolve(dir, "dist/extension.js"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  external: ["vscode"],
  sourcemap: true,
  alias: {
    "#": path.resolve(dir, "src"),
    "@core": path.resolve(dir, "../sim/dist"),
  },
});
