import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

// 切り替え（画面のデザインの「コンポーネント集」の切り替え）。高さ 32px。
// トレースの「表」と「そのままの行」のように、並べたうちの 1 つを選ぶ。
// 選んだ側は gray-900 の地で、ホバーしても変わらない。選んでいない側は、
// ホバーで gray-50、押したら gray-100。使えないときは、選んだ側が gray-200、
// 選んでいない側が gray-100 の地で、文字はどちらも gray-400。

export type SegmentedOption<T extends string> = {
  value: T;
  label: ReactNode;
};

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** まとまりの名前（例: 「表示の形」）。読み上げに使う。 */
  "aria-label": string;
  disabled?: boolean;
};

export function SegmentedControl<T extends string>({ options, value, onChange, "aria-label": label, disabled = false }: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={twMerge(
        // レイアウト
        "flex shrink-0",
        // 見た目（中のボタンの地を角で切り取る）
        "overflow-hidden rounded-md border border-gray-300",
        // 使えないとき
        disabled && "border-gray-200",
      )}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => {
              if (!selected) onChange(o.value);
            }}
            className={twMerge(
              // レイアウト
              "grow",
              // 大きさ
              "h-8 px-3",
              // 文字
              "font-sans text-xs font-normal",
              // 見た目（2 つ目からは左に区切りの線）
              "border-gray-300 cursor-pointer",
              i > 0 && "border-l",
              selected
                ? [
                  // 選んだ側の見た目。ホバーしても変えない
                  "bg-gray-900 text-white",
                  // 選んだ側の使えないとき
                  "disabled:bg-gray-200 disabled:text-gray-400",
                ]
                : [
                  // 選んでいない側の見た目
                  "bg-white text-gray-900",
                  // ホバー
                  "enabled:hover:bg-gray-50",
                  // 押したとき
                  "enabled:active:bg-gray-100",
                  // 選んでいない側の使えないとき
                  "disabled:bg-gray-100 disabled:text-gray-400",
                ],
              // 使えないとき（どちらの側も）
              "disabled:cursor-default disabled:border-gray-200",
              // フォーカス（外枠が角で切り取るので内側に出す）
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
