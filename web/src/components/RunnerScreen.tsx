import { useState } from "react";
import { DisplayPanel } from "#/components/display/DisplayPanel";
import { ImagePanel } from "#/components/image/ImagePanel";
import { MemoryPanel } from "#/components/memory/MemoryPanel";
import { type FocusedRegister, RegisterPanel } from "#/components/register/RegisterPanel";
import { TracePanel } from "#/components/trace/TracePanel";

export function RunnerScreen() {
  // フォーカスしているレジスタ。レジスタのパネルとメモリのパネル（PR へ、SP へ）で分け合う
  const [focused, setFocused] = useState<FocusedRegister | undefined>(undefined);

  return (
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
  );
}
