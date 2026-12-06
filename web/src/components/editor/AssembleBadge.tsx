import { twMerge } from "tailwind-merge";

// アセンブルの結果の印（画面のデザインの「コンポーネント集: エディタの画面」の「アセンブルの結果の印」）。
// ソースのパネルの見出しの右に置く（docs/design/basic/frontend.md 3.5 節）。
// エラーがあれば「エラー N 件」（red-50 の地、red-600 の点、red-800 の文字）、
// なければ「アセンブル済み · N ワード」（blue-50 の地、blue-600 の点、blue-900 の文字。ワード数は等幅）。

export type AssembleStatus = { kind: "error"; count: number } | { kind: "ok"; words: number };

export type AssembleBadgeProps = {
  status: AssembleStatus;
};

export function AssembleBadge({ status }: AssembleBadgeProps) {
  const error = status.kind === "error";
  return (
    <div className={twMerge("flex items-center gap-1.5 rounded-full px-2.5 py-1", error ? "bg-red-50" : "bg-blue-50")}>
      <span aria-hidden="true" className={twMerge("size-2 rounded-full", error ? "bg-red-600" : "bg-blue-600")} />
      <span className={twMerge("text-xs font-semibold", error ? "text-red-800" : "text-blue-900")}>
        {status.kind === "error" ? (
          `エラー ${status.count} 件`
        ) : (
          <>
            アセンブル済み<span className="font-mono font-medium"> · {status.words} ワード</span>
          </>
        )}
      </span>
    </div>
  );
}
