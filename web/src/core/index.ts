// コアの入口（docs/design/frontend.md 4.1 節）。sim/dist/ の ES モジュールで包んだ出力を再輸出する。
// 型は sim/dist/comet2x.d.mts（Machine.d.ts と WebTools.d.ts をつないだもの）から付く。
export { Machine, WebTools } from "@core/comet2x.mjs";
export type { ImageFormatError } from "@core/comet2x.mjs";
