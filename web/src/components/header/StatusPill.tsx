import { twMerge } from "tailwind-merge";

// ヘッダーの状態表示（画面のデザインの「状態表示のバリエーション」）。右上の丸い表示。
// 段階 3 までの状態を持つ（docs/design/basic/frontend.md 2.1 節）。説明の行（PR=0018 など）は、今は出さない。

/** 状態表示の種類。waiting は HLT で割り込みを待っている、deadlock は IF が 0 のままの HLT で止まった（どちらも段階 3）。 */
export type Status =
  | { kind: "paused" }
  | { kind: "running" }
  | { kind: "breakpoint" }
  | { kind: "waiting" }
  | { kind: "powerOff"; exitCode: number }
  | { kind: "deadlock" };

export type StatusPillProps = {
  status: Status;
};

type Look = { label: string; pill: string; dot: string; code?: string };

function lookOf(status: Status): Look {
  switch (status.kind) {
    case "paused":
      return { label: "一時停止中", pill: "bg-gray-100 text-gray-700", dot: "bg-gray-500" };
    case "running":
      // 動いていることを、点のまわりの薄い輪で示す
      return { label: "実行中", pill: "bg-blue-50 text-blue-900", dot: "bg-blue-600 ring-3 ring-blue-600/25" };
    case "breakpoint":
      return { label: "ブレークポイント", pill: "bg-orange-50 text-orange-900", dot: "bg-orange-700" };
    case "waiting":
      // 止まっているのではなく待っているので、点は実行中と同じ輪付きにする
      return { label: "割り込み待ち", pill: "bg-gray-100 text-gray-700", dot: "bg-blue-600 ring-3 ring-blue-600/25" };
    case "powerOff":
      // 終了コード 0（テストなら成功）はメイン、0 以外はアクセント
      return status.exitCode === 0
        ? { label: "電源オフ", pill: "bg-blue-50 text-blue-900", dot: "bg-blue-600", code: "終了コード 0" }
        : { label: "電源オフ", pill: "bg-orange-50 text-orange-900", dot: "bg-orange-700", code: `終了コード ${status.exitCode}` };
    case "deadlock":
      return { label: "異常停止: 目覚めない", pill: "bg-red-800 text-white", dot: "bg-white" };
  }
}

export function StatusPill({ status }: StatusPillProps) {
  const look = lookOf(status);
  return (
    <div role="status" className={twMerge("inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold", look.pill)}>
      <span aria-hidden="true" className={twMerge("size-2 rounded-full", look.dot)} />
      <span>{look.label}</span>
      {look.code !== undefined && <span className="font-mono">{look.code}</span>}
    </div>
  );
}
