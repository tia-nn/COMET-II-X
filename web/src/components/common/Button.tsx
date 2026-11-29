import type { ButtonHTMLAttributes, ReactNode } from "react";
import { twMerge } from "tailwind-merge";

// ボタン（画面のデザインの「コンポーネント集」のボタン）。切り替えのボタンは ToggleButton.tsx。
// ホバーで地を 1 段濃く、押したらもう 1 段濃くする。使えないボタンは種類によらず
// gray-100 の地と gray-400 の文字で、ホバーしても変わらない。

export const buttonBase = twMerge(
  // レイアウト
  "inline-flex shrink-0 items-center",
  // 文字
  "font-sans",
  // 見た目
  "rounded-md border cursor-pointer",
  // 使えないとき（種類によらない）
  "disabled:cursor-default disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400",
  // フォーカス
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
);

const variants = {
  // 主ボタン: 画面に 1 つだけ
  primary: twMerge(
    // レイアウト
    "gap-1.5",
    // 大きさ
    "h-11 px-4",
    // 文字
    "text-sm font-semibold",
    // 見た目
    "border-blue-600 bg-blue-600 text-white",
    // ホバー
    "enabled:hover:border-blue-700 enabled:hover:bg-blue-700",
    // 押したとき
    "enabled:active:border-blue-800 enabled:active:bg-blue-800",
  ),
  // 普通のボタン
  normal: twMerge(
    // レイアウト
    "gap-1.5",
    // 大きさ
    "h-11 px-3.5",
    // 文字
    "text-sm font-medium",
    // 見た目
    "border-gray-300 bg-white text-gray-900",
    // ホバー
    "enabled:hover:border-gray-400 enabled:hover:bg-gray-50",
    // 押したとき
    "enabled:active:border-gray-400 enabled:active:bg-gray-100",
  ),
} as const;

export type NativeButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "type">;

export type ButtonProps = NativeButtonProps & {
  variant?: keyof typeof variants;
  /** medium は高さ 44px（ヘッダー）。small は高さ 32px で、選んでいない ToggleButton と同じ見た目（メモリの「VTB へ」）。 */
  size?: "medium" | "small";
  /** 文字の左に置くアイコン（16px の SVG）。 */
  icon?: ReactNode;
  children: ReactNode;
};

/** 小さいボタン。大きさと文字は ToggleButton に揃える。 */
const small = "h-8 px-2.5 text-xs font-normal";

/** ボタン。ヘッダーの開く、リセット、ステップ、実行など（高さ 44px）と、メモリの「VTB へ」（高さ 32px）。 */
export function Button({ variant = "normal", size = "medium", icon, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={twMerge(buttonBase, variants[variant], size === "small" && small)} {...rest}>
      {icon}
      {children}
    </button>
  );
}
