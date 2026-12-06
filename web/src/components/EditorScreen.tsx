import { useRef } from "react";
import { AssembledImagePanel } from "#/components/editor/AssembledImagePanel";
import { LabelPanel } from "#/components/editor/LabelPanel";
import type { SourceEditorHandle } from "#/components/editor/SourceEditor";
import { SourcePanel } from "#/components/editor/SourcePanel";

export function EditorScreen() {
  // ソースの編集の「行と桁へ移る」。問題の一覧とラベルの表で分け合う（docs/design/basic/frontend.md 3.5 節）
  const sourceEditor = useRef<SourceEditorHandle>(null);

  // エディタの画面（docs/design/basic/frontend.md 3.8 節）: ソースのパネルを左に、ラベルの表とイメージのパネルを縦に並べた列を右に置く。
  // ソースのパネルは幅 640px から伸び、右の列は幅 360px から。横に入らなければ、右の列がソースのパネルの下に回る。
  // ソースのパネルの高さは画面の高さに合わせ、ソースの編集の部分の中でスクロールする。低すぎる画面では、画面ごとスクロールする。
  // 右の列が下に回ったときは、この中をスクロールして見る
  return (
    <main className="mx-auto flex h-full min-h-160 w-full max-w-360 flex-wrap items-start gap-4 overflow-auto p-5">
      <SourcePanel editorRef={sourceEditor} />
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-4">
        <LabelPanel editorRef={sourceEditor} />
        <AssembledImagePanel />
      </div>
    </main>
  );
}
