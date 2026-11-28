import type { Preview } from "@storybook/react-vite";
import "../src/styles/index.css";

const preview: Preview = {
  // すべての story ファイルに、story を全部並べた Docs のページを付ける
  tags: ["autodocs"],
};

export default preview;
