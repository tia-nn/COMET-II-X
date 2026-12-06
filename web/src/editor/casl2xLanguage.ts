// CASL II/X の色分け（docs/design/basic/frontend.md 3.5 節）。CodeMirror の StreamLanguage で、字句を簡単に分けて付ける。
// - 行の頭から空白までがラベル、次の語が命令、その後がオペランド
// - `'` で囲んだところが文字定数（中の `''` は `'`）、引用の外の `;` から後が注釈
// - `;` で始まる行（前に空白があってもよい）は全体が注釈
// 誤りは判定しない（誤りはアセンブラの errors だけから出す）。

import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { tags } from "@lezer/highlight";

/** 行の中で、いまどこを読んでいるか。 */
type Phase = "label" | "op" | "operand";

type State = { phase: Phase };

const casl2x = StreamLanguage.define<State>({
  name: "casl2x",
  startState: () => ({ phase: "label" }),
  token(stream, state) {
    if (stream.sol()) {
      state.phase = "label";
      // 空白の後に ; が来る行は、全体が注釈
      if (stream.match(/^[ \t]*;/, false)) {
        stream.skipToEnd();
        return "comment";
      }
    }
    if (stream.eatSpace()) {
      // ラベルを書かなかった行（頭が空白）は、次の語が命令
      if (state.phase === "label") state.phase = "op";
      return null;
    }
    if (stream.peek() === ";") {
      stream.skipToEnd();
      return "comment";
    }
    switch (state.phase) {
      case "label":
        stream.eatWhile(/[^\s;]/);
        state.phase = "op";
        return "labelName";
      case "op":
        stream.eatWhile(/[^\s;]/);
        state.phase = "operand";
        return "keyword";
      case "operand":
        if (stream.peek() === "'") {
          stream.next();
          for (let ch = stream.next(); ch !== undefined; ch = stream.next()) {
            if (ch === "'") {
              // `''` は中の `'`。閉じではない
              if (stream.peek() === "'") stream.next();
              else break;
            }
          }
          return "string";
        }
        stream.eatWhile(/[^\s;']/);
        return null;
    }
  },
});

// 色はデザインの「コンポーネント集: エディタの画面」の「ソースの行」の色分け
const highlight = HighlightStyle.define([
  { tag: tags.labelName, class: "font-semibold text-blue-900" },
  { tag: tags.keyword, class: "font-semibold text-gray-900" },
  { tag: tags.string, class: "text-orange-900" },
  { tag: tags.comment, class: "text-gray-500" },
]);

/** CASL II/X の色分け。 */
export function casl2xLanguage(): Extension {
  return [casl2x, syntaxHighlighting(highlight)];
}
