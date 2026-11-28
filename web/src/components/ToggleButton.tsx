import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import { buttonBase, type NativeButtonProps } from "./Button";

// トグルボタン。高さ 32px。
// メモリのダンプの「PR へ」「SP へ」のように、いま選んでいる先を示す。
// 選んでいる側は blue-50 の地で、ホバーしても変わらない。

export type ToggleButtonProps = NativeButtonProps & {
  /** 選んでいるか。aria-pressed に出す。 */
  pressed?: boolean;
  children: ReactNode;
};

export function ToggleButton({ pressed = false, children, ...rest }: ToggleButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={twMerge(
        buttonBase,
        // 大きさ
        "h-8 px-2.5",
        // 文字
        "text-xs",
        // 見た目（枠は選んでいてもいなくても同じ）
        "border-gray-300",
        pressed
          ? [
            // 選んでいる: 文字と見た目。ホバーしても変えない
            "font-semibold",
            "bg-blue-50 text-blue-900",
          ]
          : [
            // 選んでいない: 文字と見た目
            "font-normal",
            "bg-white text-gray-900",
            // ホバー
            "enabled:hover:border-gray-400 enabled:hover:bg-gray-50",
            // 押したとき
            "enabled:active:border-gray-400 enabled:active:bg-gray-100",
          ],
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
