import { useRef } from "react";
import type { SourceEditorHandle } from "#/components/editor/SourceEditor";
import { SourcePanel } from "#/components/editor/SourcePanel";

export function EditorScreen() {
  // ソースの編集の「行と桁へ移る」。問題の一覧と、後で足すラベルの表で分け合う（docs/design/frontend.md 5.5 節）
  const sourceEditor = useRef<SourceEditorHandle>(null);

  // エディタの画面: 今はソースのパネルだけを、幅いっぱいに置く（ラベルの表とイメージのパネルはまだない）。
  // パネルの高さは画面の高さに合わせ、ソースの編集の部分の中でスクロールする。低すぎる画面では、画面ごとスクロールする
  return (
    <main className="mx-auto flex flex-wrap w-full max-w-360 h-full min-h-160 p-5">
      <SourcePanel editorRef={sourceEditor} />
      <div className="basis-80">
        <div>labels</div>
        <div>image</div>
      </div>
    </main>
  );
}
