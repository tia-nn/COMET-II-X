import { twMerge } from "tailwind-merge";
import { ErrorIcon } from "#/components/icon/ErrorIcon";
import type { Casl2xError } from "#/core/index";

// 問題の一覧（画面のデザインの段階 4a の「問題」と、「コンポーネント集: エディタの画面」の「問題の一覧」）。
// ソースのパネルの下に置く（docs/design/basic/frontend.md 3.5 節）。
// - 見出し「問題」と件数（1 件以上は red-50 / red-800、0 は gray-100 / gray-500）。0 件なら「問題はありません。」の文。
// - 並びは errors の順（アセンブラの並び）。1 件を 1 つのボタンにし、`名前:行:桁`、理由、右端にその行の命令の語を出す。桁が 0 なら `名前:行`。
// - 押すと onGoTo にその行と桁を渡す（エディタのその位置へ移る）。
// - 行が 0 のもの（START が 1 つもないなど）は、位置を出さず、押せない（ボタンにしない）。
// - カーソルのある行の問題は red-50 の地。
// - 件数が多ければ、一覧の中でスクロールする（高さの上限は 240px）。

export type ProblemListProps = {
  errors: readonly Casl2xError[];
  /** 今のファイルの名前。カーソルの行の問題を決めるのに使う。 */
  fileName: string;
  /** カーソルの行（1 から）。 */
  cursorLine: number;
  /** その行の命令の語。 */
  instructionAt: (line: number) => string;
  onGoTo: (line: number, column: number) => void;
};

/** 1 件の中の並び（印、位置、理由、命令の語）。 */
const rowClassName = "flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left font-sans text-sm text-gray-900";

export function ProblemList({ errors, fileName, cursorLine, instructionAt, onGoTo }: ProblemListProps) {
  const count = errors.length;
  return (
    <div className="border-t border-gray-200">
      <div className="flex items-center gap-2 px-3.5 py-2.5">
        <h3 className="m-0 text-sm font-semibold text-gray-900">問題</h3>
        <span
          className={twMerge(
            "min-w-5 rounded-full px-1.5 py-px text-center font-mono text-xs font-semibold",
            count > 0 ? "bg-red-50 text-red-800" : "bg-gray-100 text-gray-500",
          )}
        >
          {count}
        </span>
      </div>
      {count === 0 ? (
        <p className="m-0 px-3.5 pb-3.5 text-sm text-gray-500">問題はありません。</p>
      ) : (
        <ul className="m-0 max-h-60 list-none overflow-auto px-1.5 pb-2.5">
          {errors.map((e, i) => {
            const located = e.line >= 1;
            const content = (
              <>
                <span className="flex w-5 shrink-0 justify-center">
                  <ErrorIcon />
                </span>
                <span className="min-w-27 shrink-0 font-mono text-xs text-gray-500">
                  {located && (e.column >= 1 ? `${e.file}:${e.line}:${e.column}` : `${e.file}:${e.line}`)}
                </span>
                <span className="min-w-0 flex-1">{e.message}</span>
                {located && <span className="shrink-0 font-mono text-xs text-gray-500">{instructionAt(e.line)}</span>}
              </>
            );
            const current = located && e.file === fileName && e.line === cursorLine;
            return (
              <li key={i}>
                {located ? (
                  <button
                    type="button"
                    onClick={() => onGoTo(e.line, e.column)}
                    className={twMerge(
                      rowClassName,
                      "cursor-pointer bg-transparent",
                      current && "bg-red-50",
                      // ホバー（カーソルの行の地は残す）
                      !current && "hover:bg-gray-50",
                      // フォーカス
                      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600",
                    )}
                  >
                    {content}
                  </button>
                ) : (
                  <div className={rowClassName}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
