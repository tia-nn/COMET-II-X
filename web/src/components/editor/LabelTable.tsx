import type { LabelRow } from "#/editor/labelTable";

// ラベルの表（画面のデザインの段階 4a の「ラベル」と、「コンポーネント集: エディタの画面」の「ラベルの表」）。
// docs/design/basic/frontend.md 3.6 節。
// - 列は、名前（blue-800 の等幅の太字）、番地（等幅）、行（等幅の gray-500）、補足（gray-500 の 12px）。
// - 行のどこを押しても onGoTo に定義の行を渡す。キーボードで選べるように、名前の欄をボタンにする。
// - 件数が多ければ、表の中でスクロールする（高さの上限は 320px）。

export type LabelTableProps = {
  rows: readonly LabelRow[];
  onGoTo: (line: number) => void;
};

export function LabelTable({ rows, onGoTo }: LabelTableProps) {
  return (
    <div className="max-h-80 overflow-auto pt-1 pb-2">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500">
            <th scope="col" className="px-3.5 py-1.5 font-medium">
              名前
            </th>
            <th scope="col" className="px-2.5 py-1.5 font-medium">
              番地
            </th>
            <th scope="col" className="px-2.5 py-1.5 font-medium">
              行
            </th>
            <th scope="col" className="py-1.5 pr-3.5 pl-2.5 font-medium">
              <span className="sr-only">補足</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            // 行のどこを押しても移る。キーボードでは名前のボタンで移る（行はフォーカスを受けない）
            <tr key={`${r.name}:${r.line}`} onClick={() => onGoTo(r.line)} className="cursor-pointer border-t border-gray-100 hover:bg-gray-50">
              <td className="p-0">
                <button
                  type="button"
                  aria-label={`${r.name} の定義の行（${r.line} 行）へ`}
                  // 行の onClick と二重に呼ばないように、ここでは止める
                  onClick={(e) => {
                    e.stopPropagation();
                    onGoTo(r.line);
                  }}
                  className="w-full cursor-pointer bg-transparent px-3.5 py-1.5 text-left font-mono font-semibold text-blue-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
                >
                  {r.name}
                </button>
              </td>
              <td className="px-2.5 py-1.5 font-mono text-gray-900">{r.address}</td>
              <td className="px-2.5 py-1.5 font-mono text-gray-500">{r.line}</td>
              <td className="py-1.5 pr-3.5 pl-2.5 text-xs text-gray-500">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
