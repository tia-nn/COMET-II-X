import { twMerge } from "tailwind-merge";
import { hex, hexWord } from "../../sim/format";

// トレースの表（画面のデザインの段階 1 の「トレース」の表）。
// 列は #、PR、IW、命令、更新、FR、MW。新しい行が下で、最新の行は地を orange-50 にする。
// 列の見出しはスクロールしても上に残す。どの行を並べ、何を出すかは、使う側（TracePanel）が決めて rows で渡す。

/** 表の 1 行（命令の行）。 */
export type TraceRow = {
  /** 通し番号。 */
  n: number;
  pr: number;
  iw: readonly number[];
  /** 逆アセンブルした命令。 */
  asm: string;
  /** 「更新」欄（「GR1 ← 0005」など）。比べる前の行がなければ undefined で、欄を空にする。 */
  updates: readonly string[] | undefined;
  fr: number;
  mw: { address: number; value: number } | undefined;
  /** 最新の行か。 */
  latest: boolean;
};

export type TraceTableProps = {
  rows: readonly TraceRow[];
};

export function TraceTable({ rows }: TraceTableProps) {
  return (
    <table className="w-full min-w-220 border-collapse font-mono text-sm">
      <thead className="sticky top-0 bg-white">
        <tr className="text-left text-xs text-gray-500">
          <th scope="col" className="px-3.5 py-2 font-medium">
            #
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
        {rows.map((row) => (
          <tr key={row.n} className={twMerge("border-t border-gray-100", row.latest && "bg-orange-50")}>
            <td className="px-3.5 py-1.5 text-gray-500">{row.n}</td>
            <td className="px-2.5 py-1.5 text-gray-900">{hexWord(row.pr)}</td>
            <td className="px-2.5 py-1.5 text-gray-900">{row.iw.map(hexWord).join(",")}</td>
            <td className="px-2.5 py-1.5 text-gray-700">{row.asm}</td>
            <td className="px-2.5 py-1.5 font-medium text-orange-700">{row.updates?.join(", ")}</td>
            <td className="px-2.5 py-1.5 text-gray-900">{hex(row.fr, 2)}</td>
            <td className="py-1.5 pr-3.5 pl-2.5 text-gray-500">{row.mw === undefined ? "-" : `${hexWord(row.mw.address)}:${hexWord(row.mw.value)}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
