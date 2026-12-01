import { useRef, useState } from "react";
import { DisplayPanel } from "#/components/display/DisplayPanel";
import type { SourceEditorHandle } from "#/components/editor/SourceEditor";
import { SourcePanel } from "#/components/editor/SourcePanel";
import { Header } from "#/components/header/Header";
import type { AppMode } from "#/components/header/ScreenTabs";
import { ImagePanel } from "#/components/image/ImagePanel";
import { MemoryPanel } from "#/components/memory/MemoryPanel";
import { type FocusedRegister, RegisterPanel } from "#/components/register/RegisterPanel";
import { TracePanel } from "#/components/trace/TracePanel";

type ScreenProps = {
  mode: AppMode;
  /** モードを切り替える。ヘッダーの画面の切り替えに渡す */
  onModeChange: (mode: AppMode) => void;
};

// 画面の中身。SimContext と EditorContext から読む（story では作り物を入れる）。
// パネルは docs/design/frontend.md 2.2 節の components/ に足していく。
export function Screen({ mode, onModeChange }: ScreenProps) {
  // フォーカスしているレジスタ。レジスタのパネルとメモリのパネル（PR へ、SP へ）で分け合う
  const [focused, setFocused] = useState<FocusedRegister | undefined>(undefined);
  // ソースの編集の「行と桁へ移る」。問題の一覧と、後で足すラベルの表で分け合う（docs/design/frontend.md 5.5 節）
  const sourceEditor = useRef<SourceEditorHandle>(null);
  // エディタの画面: 今はソースのパネルだけを、幅いっぱいに置く（ラベルの表とイメージのパネルはまだない）。
  // パネルの高さは画面の高さに合わせ、ソースの編集の部分の中でスクロールする。低すぎる画面では、画面ごとスクロールする
  if (mode === "editor") {
    return (
      <div className="flex h-screen min-h-160 flex-col">
        <Header mode={mode} onModeChange={onModeChange} />
        <main className="mx-auto flex min-h-0 w-full max-w-360 flex-1 flex-col p-5">
          <SourcePanel editorRef={sourceEditor} />
        </main>
      </div>
    );
  }
  return (
    <div className="min-h-screen">
      <Header mode={mode} onModeChange={onModeChange} />
      <main className="mx-auto flex max-w-360 flex-col gap-4 p-5">
        {/* パネルの並び。幅が足りなければ折り返す */}
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 grow basis-70">
            <RegisterPanel focused={focused} />
          </div>
          <div className="min-w-0 grow-3 basis-140">
            <MemoryPanel focused={focused} onFocusChange={setFocused} />
          </div>
          <div className="min-w-0 grow-2 basis-100">
            <ImagePanel />
          </div>
        </div>
        <DisplayPanel />
        <TracePanel />
      </main>
    </div>
  );
}
