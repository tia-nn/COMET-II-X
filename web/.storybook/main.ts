import type { StorybookConfig } from "@storybook/react-vite";

// パネルを、コアやほかのパネルから切り離して見るための Storybook。
// Vite の設定（vite.config.ts）はそのまま読まれるので、@core の alias も効く。
const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  // 使用状況を Storybook の開発元へ送らない
  core: { disableTelemetry: true },
};

export default config;
