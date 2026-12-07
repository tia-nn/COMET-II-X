import { useState } from "react";
import { EditorScreen } from "#/components/EditorScreen";
import { Header } from "#/components/header/Header";
import { RunnerScreen } from "#/components/RunnerScreen";
import type { AppMode } from "#/model";

// 画面の中身。SimContext と EditorContext から読む（story では作り物を入れる）。
// パネルは docs/design/detail/frontend.md 2.2 節の components/ に足していく。
export function Screen() {
  // 実行モードとエディタモードのどちらの画面を出すか。開いたときは実行モード。
  // タブを切り替えても編集の履歴やスクロール位置が残るよう、両方の画面をマウントしたまま hidden で切り替える
  const [mode, setMode] = useState<AppMode>("run");
  const run = mode === "run";

  return (
    <div className={run ? "min-h-screen" : "flex h-screen flex-col"}>
      <Header mode={mode} onModeChange={setMode} />
      <div className={run ? "contents" : "hidden"}>
        <RunnerScreen active={run} />
      </div>
      <div className={!run ? "contents" : "hidden"}>
        <EditorScreen active={!run} />
      </div>
    </div>
  );
}
