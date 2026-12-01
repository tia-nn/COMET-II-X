import { useState } from "react";
import { Checkbox } from "#/components/common/Checkbox";
import { Panel } from "#/components/common/Panel";
import { DisplayScreen } from "#/components/display/DisplayScreen";
import { useSim } from "#/hooks/useSim";
import { displayLines } from "#/sim/display";

// ディスプレイのパネル（画面のデザインの段階 3 の「ディスプレイ」。docs/design/frontend.md 4.7 節）。
// useSim で SimView につなぎ、ディスプレイの領域を描くたびに peekMemory で読む（2,000 ワード）。
// 「桁と行の目盛りを出す」は、このパネルの useState に持ち、保存しない。

export function DisplayPanel() {
  const { view } = useSim();
  const [showRuler, setShowRuler] = useState(false);
  const lines = displayLines((address) => view.machine.peekMemory(address));
  return (
    <Panel
      title="ディスプレイ"
      note="80 桁 × 25 行。E000 +（行 × 128）+ 桁"
      actions={
        <div className="ml-auto">
          <Checkbox label="桁と行の目盛りを出す" checked={showRuler} onChange={setShowRuler} />
        </div>
      }
    >
      <div className="overflow-x-auto p-3.5">
        <DisplayScreen lines={lines} showRuler={showRuler} />
      </div>
    </Panel>
  );
}
