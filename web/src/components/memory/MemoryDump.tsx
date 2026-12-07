import { MemoryWord, type WordMarks } from "#/components/memory/MemoryWord";
import { hexWord, jisX0201Char } from "#/viewModel/format";
import { DUMP_COLUMNS } from "#/viewModel/memoryPanel";

// メモリのダンプの表（画面のデザインの段階 3 の「メモリ」の表）。
// 行ごとに、先頭の番地、8 ワードの値、文字の列（下位 8 ビットを JIS X 0201 として。docs/design/basic/frontend.md 2.3 節）。
// どの番地を読み、どう強調するかは、使う側（MemoryPanel）が viewModel/memoryPanel.ts で決めて rows で渡す。
// 64K ワードを全部は描かない（docs/design/detail/frontend.md 3.7 節）。使う側は、スクロールして見えている行と前後の数行だけを rows で渡し、
// その上と下に隠れている行の数を before と after で渡す。隠れている行は、高さだけを持つ空の行で埋める。
// 行の高さは DUMP_ROW_HEIGHT（px）で揃える。列の見出しはスクロールしても上に残す。

/** ダンプの 1 ワード。 */
export type DumpWord = WordMarks & { address: number; value: number };

/** ダンプの 1 行。words は 8 つ。 */
export type DumpRow = { base: number; words: readonly DumpWord[] };

/** 1 行の高さ（px）。行の h-8 と合わせる。列の見出しの行も同じ高さ。 */
export const DUMP_ROW_HEIGHT = 32;

export type MemoryDumpProps = {
  rows: readonly DumpRow[];
  /** rows の上に隠れている行の数。 */
  before?: number;
  /** rows の下に隠れている行の数。 */
  after?: number;
};

const COLUMN_OFFSETS = Array.from({ length: DUMP_COLUMNS }, (_, i) => i);

/** 隠れている行の代わりに、高さだけを持つ空の行。 */
function Spacer({ count }: { count: number }) {
  return count > 0 ? <tr style={{ height: count * DUMP_ROW_HEIGHT }} /> : null;
}

export function MemoryDump({ rows, before = 0, after = 0 }: MemoryDumpProps) {
  return (
    <table className="w-full min-w-140 border-collapse font-mono text-sm">
      {/* スクロールしても上に残す。セルの左上の名前より前に出す */}
      <thead className="sticky top-0 z-10 bg-white">
        <tr className="h-8 text-xs text-gray-500">
          <th scope="col" className="pr-2.5 text-left font-medium">
            番地
          </th>
          {COLUMN_OFFSETS.map((c) => (
            <th key={c} scope="col" className="text-center font-medium">
              +{c}
            </th>
          ))}
          <th scope="col" className="pl-3 text-left font-medium">
            文字
          </th>
        </tr>
      </thead>
      <tbody>
        <Spacer count={before} />
        {rows.map((row) => (
          <tr key={row.base} className="h-8">
            <th scope="row" className="py-1 pr-2.5 text-left font-medium text-gray-500">
              {hexWord(row.base)}
            </th>
            {row.words.map((word) => (
              <td key={word.address} className="p-0.5">
                <MemoryWord {...word} />
              </td>
            ))}
            <td className="py-1 pl-3 tracking-widest whitespace-pre text-gray-400">{row.words.map((word) => jisX0201Char(word.value)).join("")}</td>
          </tr>
        ))}
        <Spacer count={after} />
      </tbody>
    </table>
  );
}
