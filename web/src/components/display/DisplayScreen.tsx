import { columnRuler } from "#/viewModel/display";

// ディスプレイの画面（画面のデザインの段階 3 の「ディスプレイ」の中身）。80 桁 × 25 行の文字を、暗い地に出す。
// 目盛りを出すときは、上に桁の目盛り 2 行、左に行の番号（00〜24）を薄い文字で添える（docs/design/basic/frontend.md 2.7 節）。
// 幅が足りなければ、使う側の箱で横にスクロールする。

export type DisplayScreenProps = {
  /** 表示する行（viewModel/display.ts の displayLines）。 */
  lines: readonly string[];
  /** 桁と行の目盛りを出すか。 */
  showRuler?: boolean;
};

/** 行の番号の列の幅（2 桁と空白）。 */
const GUTTER = "   ";

export function DisplayScreen({ lines, showRuler = false }: DisplayScreenProps) {
  const [tens, ones] = columnRuler();
  return (
    <div className="box-border w-max min-w-full rounded-md bg-gray-900 px-3.5 py-3">
      <pre className="m-0 font-mono text-xs whitespace-pre text-gray-100">
        {showRuler && (
          <span aria-hidden="true" className="text-gray-500">
            {`${GUTTER}${tens}\n${GUTTER}${ones}\n`}
          </span>
        )}
        {lines.map((line, row) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 行の番号が行の位置そのもので、並びは変わらない
          <span key={row}>
            {showRuler && (
              <span aria-hidden="true" className="text-gray-500">
                {String(row).padStart(2, "0")}{" "}
              </span>
            )}
            {line}
            {row < lines.length - 1 && "\n"}
          </span>
        ))}
      </pre>
    </div>
  );
}
