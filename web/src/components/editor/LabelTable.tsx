import type { LabelGroup, LabelRow } from "#/editor/labelTable";

// ラベルの表（画面のデザインの段階 4b の「ラベル」と、「コンポーネント集: エディタの画面」の「ラベルの表」）。
// docs/design/basic/frontend.md 3.6 節。
// - プログラムごとに、入口名（gray-700 の等幅の 12px の太字）とファイルのパス（gray-500 の等幅の 12px）の見出しの行を置き、その下に表を置く。
// - 列は、名前（blue-800 の等幅の太字）、番地（等幅）、行（等幅の gray-500）、補足（gray-500 の 12px）。
//   デザインの段階 4b は列の見出しを出さないので、列の見出しは読み上げにだけ出す。
// - 行のどこを押しても onGoTo にその行（定義したファイルと行を持つ）を渡す。キーボードで選べるように、名前の欄をボタンにする。
// - 件数が多ければ、表の中でスクロールする（高さの上限は 320px）。

export type LabelTableProps = {
  groups: readonly LabelGroup[];
  onGoTo: (row: LabelRow) => void;
};

export function LabelTable({ groups, onGoTo }: LabelTableProps) {
  return (
    <div className="max-h-80 overflow-auto pt-1 pb-2">
      {groups.map((g) => (
        <div key={g.program}>
          <div className="flex min-w-0 items-baseline gap-2 px-3.5 pt-2.5 pb-0.5 font-mono text-xs">
            <span className="shrink-0 font-semibold text-gray-700">{g.program}</span>
            <span className="min-w-0 truncate text-gray-500">{g.file}</span>
          </div>
          <table aria-label={`${g.program} のラベル`} className="w-full border-collapse text-sm">
            <thead className="sr-only">
              <tr>
                <th scope="col">名前</th>
                <th scope="col">番地</th>
                <th scope="col">行</th>
                <th scope="col">補足</th>
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r) => (
                // 行のどこを押しても移る。キーボードでは名前のボタンで移る（行はフォーカスを受けない）
                <tr key={`${r.name}:${r.line}`} onClick={() => onGoTo(r)} className="cursor-pointer border-t border-gray-100 hover:bg-gray-50">
                  <td className="w-3/10 p-0">
                    <button
                      type="button"
                      aria-label={`${r.name} の定義の行（${r.file} の ${r.line} 行）へ`}
                      // 行の onClick と二重に呼ばないように、ここでは止める
                      onClick={(e) => {
                        e.stopPropagation();
                        onGoTo(r);
                      }}
                      className="w-full cursor-pointer bg-transparent px-3.5 py-1.25 text-left font-mono font-semibold text-blue-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {r.name}
                    </button>
                  </td>
                  <td className="px-2.5 py-1.25 font-mono text-gray-900">{r.address}</td>
                  <td className="px-2.5 py-1.25 font-mono text-gray-500">{r.line}</td>
                  <td className="py-1.25 pr-3.5 pl-2.5 text-xs text-gray-500">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
