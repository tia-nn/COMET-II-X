// トレースのそのままの行（画面のデザインの段階 1 の「トレース」の「そのままの行」）。
// コアが出した文字列を 1 行ずつそのまま並べる（シミュレータ仕様 2 章の形。停止の行も含む）。新しい行が下。

export type TraceRawProps = {
  lines: readonly string[];
};

export function TraceRaw({ lines }: TraceRawProps) {
  return <pre className="m-0 px-3.5 py-2 font-mono text-sm leading-6 whitespace-pre text-gray-700">{lines.join("\n")}</pre>;
}
