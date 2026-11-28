import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

// 選ぶ欄（画面のデザインの「コンポーネント集」の「入力と表示の欄」の選ぶ欄）。高さ 36px。
// ヘッダーの「速さ」のように、左に名前を付けた select。選択肢の一覧はブラウザのものを使う。

export type SelectOption<T extends string> = {
  value: T;
  label: ReactNode;
};

export type SelectProps<T extends string> = {
  /** 欄の左に出す名前（例: 「速さ」）。読み上げにも使う。 */
  label: ReactNode;
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

export function Select<T extends string>({ label, options, value, onChange }: SelectProps<T>) {
  return (
    <label className="flex items-center gap-1.5 text-sm text-gray-500">
      {label}
      <select
        value={value}
        onChange={(e) => {
          // 選べるのは options の値だけなので、T として扱ってよい
          onChange(e.target.value as T);
        }}
        className={twMerge(
          // 大きさ
          "h-9 px-2",
          // 文字
          "font-sans text-sm",
          // 見た目
          "rounded-md border border-gray-300 bg-white text-gray-900 cursor-pointer",
          // フォーカス
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
