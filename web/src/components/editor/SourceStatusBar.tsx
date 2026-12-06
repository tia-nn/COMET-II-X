// 状態の行（画面のデザインの「コンポーネント集: エディタの画面」の「ソースのパネルの設定と状態の行」）。
// ソースの下に、カーソルの位置（「8 行 21 桁」。等幅）と行の数（「27 行」）だけを出す（docs/design/basic/frontend.md 3.5 節）。
// 桁はアセンブラと同じく符号位置で 1 から数え、タブも 1 桁（数えるのは SourceEditor）。

export type SourceStatusBarProps = {
  /** カーソルの行（1 から）。 */
  line: number;
  /** カーソルの桁（1 から）。 */
  column: number;
  /** 行の数。 */
  lines: number;
};

export function SourceStatusBar({ line, column, lines }: SourceStatusBarProps) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-200 bg-gray-50 px-3.5 py-1.5 text-xs text-gray-500">
      <span className="font-mono">
        {line} 行 {column} 桁
      </span>
      <span>{lines} 行</span>
    </div>
  );
}
