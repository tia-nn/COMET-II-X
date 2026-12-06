import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// @core は、コアの JS の出力（sim/dist/）を指す（docs/design/detail/frontend.md 2.2 節）。
// sim/dist/ はコミットしないので、使う前に `npx task build` でコアをビルドする。
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@core": fileURLToPath(new URL("../sim/dist/", import.meta.url)),
    },
  },
});
