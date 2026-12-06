import { MemoryWord } from "#/components/memory/MemoryWord";
import { hexWord, signedDecimal } from "#/viewModel/format";
import { STACK_WORDS } from "#/viewModel/memoryPanel";

// スタック（画面のデザインの「値の一覧（スタック、装置レジスタ）」のスタック）。
// SP から 8 ワードを、オフセット、番地、値、値の符号付き 10 進の 4 列で並べる。空かどうか、底、フレームは出さない（docs/design/basic/frontend.md 2.4 節）。
// SP の印（青の枠）は付けない（SP+0 がいつも SP のため）。どの番地を読み、どう強調するかは、使う側（MemoryPanel）が viewModel/memoryPanel.ts で決めて words で渡す。

/** スタックの 1 ワード。offset は SP からのオフセット。written は直前の書き込み。 */
export type StackWord = { offset: number; address: number; value: number; written: boolean };

export type StackViewProps = {
  words: readonly StackWord[];
};

export function StackView({ words }: StackViewProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <h3 className="m-0 text-sm font-semibold text-gray-900">スタック</h3>
        <span className="text-xs text-gray-500">SP から {STACK_WORDS} ワード</span>
      </div>
      <div className="inline-grid grid-cols-4 items-center gap-x-3 font-mono text-sm">
        {words.map((word) => (
          <div key={word.offset} className="contents">
            <span className="py-1 font-medium text-gray-500">SP+{word.offset}</span>
            <span className="py-1 font-medium text-gray-500">{hexWord(word.address)}</span>
            <MemoryWord value={word.value} written={word.written} />
            {/* 符号付き 10 進を添える（レジスタのパネルの GR と同じ） */}
            <span className="text-right text-xs text-gray-500">{signedDecimal(word.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
