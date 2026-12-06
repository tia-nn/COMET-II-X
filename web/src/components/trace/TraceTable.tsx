import { twMerge } from "tailwind-merge";
import { hex, hexWord } from "#/viewModel/format";
import { isInterrupt, type Mode } from "#/viewModel/trace";
import type { TraceRow, TraceTrapRow } from "#/viewModel/traceRows";

// トレースの表（画面のデザインの段階 3 の「トレース」の表）。
// 列は #、モード、PR、IW、命令、更新、FR、MW。新しい行が下で、最新の行は地を orange-50 にする。
// トラップの行は、#、PR、IW を空にし、「命令」欄に「トラップ 4（SVC）」の形で原因を出す。見た目は命令の行と同じ。
// 割り込み（ベクタ 8〜15。段階 3）への進入の行は、「割り込み 8（タイマー）」の形にする（docs/design/basic/frontend.md 2.6 節）。
// 列の見出しはスクロールしても上に残す。どの行を並べ、何を出すかは、使う側（TracePanel）が決めて rows で渡す（行は viewModel/tracePanel.ts と viewModel/traceRows.ts で作る）。

export type TraceTableProps = {
  rows: readonly TraceRow[];
};

const MODE_LABEL = { privileged: "特権", user: "ユーザー" } as const;

function ModeCell({ mode }: { mode: Mode | undefined }) {
  return (
    <td className={twMerge("px-2.5 py-1.5 font-sans text-xs text-gray-700", mode === "user" && "text-blue-900")}>
      {mode === undefined ? "" : MODE_LABEL[mode]}
    </td>
  );
}

/** トラップフレームの MW 欄。いちばん小さい番地〜いちばん大きい番地（16 ビットで回り込んでいれば、そのまま）。 */
function frameRange(mw: TraceTrapRow["mw"]): string {
  const first = mw.at(0);
  const last = mw.at(-1);
  if (first === undefined || last === undefined) {
    return "-";
  }
  return `${hexWord(last.address)}〜${hexWord(first.address)}（${mw.length} ワード）`;
}

export function TraceTable({ rows }: TraceTableProps) {
  return (
    <table className="w-full min-w-240 border-collapse font-mono text-sm">
      <thead className="sticky top-0 bg-white">
        <tr className="text-left text-xs text-gray-500">
          <th scope="col" className="px-3.5 py-2 font-medium">
            #
          </th>
          <th scope="col" className="px-2.5 py-2 font-sans font-medium">
            モード
          </th>
          <th scope="col" className="px-2.5 py-2 font-medium">
            PR
          </th>
          <th scope="col" className="px-2.5 py-2 font-medium">
            IW
          </th>
          <th scope="col" className="px-2.5 py-2 font-sans font-medium">
            命令
          </th>
          <th scope="col" className="px-2.5 py-2 font-sans font-medium">
            更新
          </th>
          <th scope="col" className="px-2.5 py-2 font-medium">
            FR
          </th>
          <th scope="col" className="py-2 pr-3.5 pl-2.5 font-medium">
            MW
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) =>
          row.kind === "inst" ? (
            <tr key={row.key} className={twMerge("border-t border-gray-100", row.latest && "bg-orange-50")}>
              <td className="px-3.5 py-1.5 text-gray-500">{row.n}</td>
              <ModeCell mode={row.mode} />
              <td className="px-2.5 py-1.5 text-gray-900">{hexWord(row.pr)}</td>
              <td className="px-2.5 py-1.5 text-gray-900">{row.iw.map(hexWord).join(",")}</td>
              <td className="px-2.5 py-1.5 text-gray-700">{row.asm}</td>
              <td className="px-2.5 py-1.5 font-medium text-orange-700">{row.updates?.join(", ")}</td>
              <td className="px-2.5 py-1.5 text-gray-900">{hex(row.fr, 2)}</td>
              <td className="py-1.5 pr-3.5 pl-2.5 text-gray-500">{row.mw === undefined ? "-" : `${hexWord(row.mw.address)}:${hexWord(row.mw.value)}`}</td>
            </tr>
          ) : (
            <tr key={row.key} className={twMerge("border-t border-gray-100", row.latest && "bg-orange-50")}>
              <td className="px-3.5 py-1.5" />
              <ModeCell mode={row.mode} />
              <td className="px-2.5 py-1.5" />
              <td className="px-2.5 py-1.5" />
              <td className="px-2.5 py-1.5 font-sans text-gray-700">
                {isInterrupt(row.vector) ? "割り込み" : "トラップ"} {row.vector}（{row.cause}）
              </td>
              <td className="px-2.5 py-1.5 font-medium text-orange-700">{row.updates?.join(", ")}</td>
              <td className="px-2.5 py-1.5 text-gray-900">{hex(row.fr, 2)}</td>
              <td className="py-1.5 pr-3.5 pl-2.5 text-gray-500">{frameRange(row.mw)}</td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}
