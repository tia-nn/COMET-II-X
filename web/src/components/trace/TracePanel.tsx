import { useLayoutEffect, useRef } from "react";
import { Panel } from "#/components/common/Panel";
import { TraceTable } from "#/components/trace/TraceTable";
import { useSim } from "#/hooks/useSim";
import { traceRows } from "#/sim/traceRows";

// トレースのパネル（画面のデザインの段階 3 の「トレース」）。実行した命令を表で見せる。
// - 描くのは、リングバッファの最新の 200 行だけ（docs/design/frontend.md 3.7 節）。解析も、その行だけを描画のときに行う（3.6 節）。
// - 表には命令の行とトラップの行を並べ、停止の行（HALT …）は出さない。停止はヘッダーの状態表示で分かる。
//   表の行（「更新」欄やモードの列を前の行と比べて作る決まり）は sim/traceRows.ts で作る。
// - 箱の高さを決めて縦にスクロールする。いちばん下を見ているあいだは、行が増えたら下へ追う。上へスクロールしていたら動かさない。
// - トレースが空なら、案内の文を出す。

/** 描く行の数。 */
const VISIBLE_LINES = 200;
/** いちばん下を見ているとみなす、下の端からの距離（px）。 */
const BOTTOM_SLACK = 4;

export function TracePanel() {
  const { view } = useSim();
  const trace = view.getTrace();
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  const start = Math.max(0, trace.length - VISIBLE_LINES);
  const rows = traceRows(trace, start);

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
    <Panel title="トレース" note="新しい行が下。各行は命令が完了した後の状態">
      {trace.length === 0 ? (
        <p className="m-0 px-3.5 py-3 text-sm text-gray-400">ステップか実行で、実行した命令がここに並びます。</p>
      ) : (
        <div ref={scroller} onScroll={onScroll} className="max-h-80 overflow-auto">
          <TraceTable rows={rows} />
        </div>
      )}
    </Panel>
  );
}
