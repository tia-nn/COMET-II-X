import { useState } from "react";
import { EditorScreen } from "#/components/EditorScreen";
import { Header } from "#/components/header/Header";
import { RunnerScreen } from "#/components/RunnerScreen";
import type { AppMode } from "#/model";

// 画面の中身。SimContext と EditorContext から読む（story では作り物を入れる）。
// パネルは docs/design/detail/frontend.md 2.2 節の components/ に足していく。
export function Screen() {
  // 実行モードとエディタモードのどちらの画面を出すか。開いたときは実行モード
  const [mode, setMode] = useState<AppMode>("run");
  const header = <Header mode={mode} onModeChange={setMode} />;

  return mode === "run" ? (
    <div className="min-h-screen">
      {header}
      <RunnerScreen />
    </div>
  ) : (
    <div className="flex h-screen flex-col">
      {header}
      <EditorScreen />
    </div>
  );
}
