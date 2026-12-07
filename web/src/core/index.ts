// コアの入口（docs/design/detail/frontend.md 2.1 節）。sim/dist/ の ES モジュールで包んだ出力を再輸出する。
// 型は sim/dist/comet2x.d.mts（Machine.d.ts、WebTools.d.ts、Casl2x.d.ts をつないだもの）から付く。

export type { Casl2xError, Casl2xLabel, Casl2xLine, Casl2xProgram, Casl2xResult, Casl2xSource, ImageFormatError } from "@core/comet2x.mjs";
export { Casl2x, Machine, WebTools } from "@core/comet2x.mjs";
