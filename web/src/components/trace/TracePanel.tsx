import { useLayoutEffect, useRef, useState } from "react";
import { useSim } from "../../hooks/useSim";
import { disassemble } from "../../sim/instruction";
import {
  instructionMode,
  instructionUpdates,
  nextState,
  parseTraceLine,
  stateBefore,
  trapMode,
  trapUpdates,
  vectorName,
} from "../../sim/trace";
import { SegmentedControl } from "../common/SegmentedControl";
import { TraceRaw } from "./TraceRaw";
import { type TraceRow, TraceTable } from "./TraceTable";

// トレースのパネル（画面のデザインの段階 1、段階 2 の「トレース」）。表とそのままの行を切り替えて見せる。
// - 描くのは、リングバッファの最新の 200 行だけ（docs/design/frontend.md 4.5 節）。解析も、その行だけを描画のときに行う（4.4 節）。
// - 表には命令の行とトラップの行を並べ、停止の行（HALT …）は出さない。停止はヘッダーの状態表示で分かる。そのままの行には出す。
// - 「更新」欄とモードの列は、1 つ前の行（命令の行かトラップの行）と比べて作る。描く範囲のいちばん上の行は、範囲の外の前の行と比べる。
//   バッファに前の行が残っていなければ、通し番号 1 の行はリセット時の値と比べ、それ以外は空にする（3.5 節）。
//   トラップの行は GR を出さないので、GR はその前の命令の行から引き継ぐ。
// - 箱の高さを決めて縦にスクロールする。いちばん下を見ているあいだは、行が増えたら下へ追う。上へスクロールしていたら動かさない。
// - トレースが空なら、案内の文を出す。
// 表示の形は、このパネルだけの状態（4.3 節）。

/** 描く行の数。 */
const VISIBLE_LINES = 200;
/** いちばん下を見ているとみなす、下の端からの距離（px）。 */
const BOTTOM_SLACK = 4;

type Mode = "table" | "raw";

const MODES = [
  { value: "table", label: "表" },
  { value: "raw", label: "そのままの行" },
] as const;

export function TracePanel() {
  const { view } = useSim();
  const trace = view.getTrace();
  const [mode, setMode] = useState<Mode>("table");
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  const start = Math.max(0, trace.length - VISIBLE_LINES);
  const lines: string[] = [];
  for (let i = start; i < trace.length; i++) {
    lines.push(trace.at(i) ?? "");
  }

  // 表の行。描く範囲の外にある、前の行の状態から比べ始める
  let previous = stateBefore(trace, start);
  const rows: TraceRow[] = [];
  let lastN: number | undefined;
  let trapsSinceLastN = 0;
  for (const line of lines) {
    const parsed = parseTraceLine(line);
    if (parsed?.kind === "inst") {
      rows.push({
        ...parsed,
        key: `inst-${parsed.n}`,
        mode: instructionMode(previous, parsed),
        asm: disassemble(parsed.iw),
        updates: instructionUpdates(previous, parsed),
        latest: false,
      });
      lastN = parsed.n;
      trapsSinceLastN = 0;
    } else if (parsed?.kind === "trap") {
      rows.push({
        kind: "trap",
        key: `trap-${lastN ?? "start"}-${trapsSinceLastN}`,
        mode: trapMode(parsed),
        vector: parsed.vector,
        cause: vectorName(parsed.vector),
        updates: trapUpdates(previous, parsed),
        fr: parsed.fr,
        mw: parsed.mw,
        latest: false,
      });
      trapsSinceLastN++;
    } else {
      continue;
    }
    previous = nextState(previous, parsed);
  }
  const last = rows.at(-1);
  if (last !== undefined) {
    last.latest = true;
  }

  // 描くたびに、いちばん下を見ていたなら下へ追う
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box !== null && atBottom.current) {
      box.scrollTop = box.scrollHeight;
    }
  });
  const onScroll = () => {
    const box = scroller.current;
    if (box !== null) {
      atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight <= BOTTOM_SLACK;
    }
  };

  return (
    <section aria-labelledby="trace-heading" className="rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-200 px-3.5 py-2.5">
        <h2 id="trace-heading" className="m-0 text-sm font-semibold text-gray-900">
          トレース
        </h2>
        <SegmentedControl aria-label="表示の形" options={MODES} value={mode} onChange={setMode} />
        <span className="text-xs text-gray-500">新しい行が下。各行は命令が完了した後の状態</span>
      </div>
      {trace.length === 0 ? (
        <p className="m-0 px-3.5 py-3 text-sm text-gray-400">ステップか実行で、実行した命令がここに並びます。</p>
      ) : (
        <div ref={scroller} onScroll={onScroll} className="max-h-80 overflow-auto">
          {mode === "table" ? <TraceTable rows={rows} /> : <TraceRaw lines={lines} />}
        </div>
      )}
    </section>
  );
}
