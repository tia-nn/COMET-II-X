import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "#": path.resolve(import.meta.dirname, "src"),
      "@core": path.resolve(import.meta.dirname, "../sim/dist"),
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
  },
});
