import { useRef } from "react";
import { AssembledImagePanel } from "#/components/editor/AssembledImagePanel";
import { FileTreePanel } from "#/components/editor/FileTreePanel";
import { LabelPanel } from "#/components/editor/LabelPanel";
import { LinkOrderPanel } from "#/components/editor/LinkOrderPanel";
import type { SourceEditorHandle } from "#/components/editor/SourceEditor";
import { SourcePanel } from "#/components/editor/SourcePanel";

export type EditorScreenProps = {
  /** この画面が表示されているか。hidden から戻ったときにエディタを計測し直すために使う。 */
  active?: boolean;
};

export function EditorScreen({ active = true }: EditorScreenProps) {
  // ソースの編集の「行と桁へ移る」。問題の一覧とラベルの表で分け合う（docs/design/basic/frontend.md 3.5 節）
  const sourceEditor = useRef<SourceEditorHandle>(null);

  // エディタの画面（docs/design/basic/frontend.md 3.8 節）: 3 つの列に並べる。
  // 左の列（幅 272px から 320px）にファイルのツリーとリンクの順、真ん中にソースのパネル（幅 560px から伸びる）、
  // 右の列（幅 360px から）にラベルの表とイメージのパネル。横に入らなければ、右の列がソースのパネルの下に回る。
  // ソースのパネルの高さは画面の高さに合わせ、ソースの編集の部分の中でスクロールする。左と右の列は中身の高さ。
  // 低すぎる画面では画面ごとスクロールし、下に回った列もこの中をスクロールして見る
  return (
    <main className="mx-auto flex h-full min-h-160 w-full max-w-360 flex-wrap items-start gap-4 overflow-auto p-5">
      <div className="flex max-w-80 min-w-0 flex-[1_1_272px] flex-col gap-4">
        <FileTreePanel />
        <LinkOrderPanel />
      </div>
      <SourcePanel editorRef={sourceEditor} active={active} />
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-4">
        <LabelPanel editorRef={sourceEditor} />
        <AssembledImagePanel />
      </div>
    </main>
  );
}
