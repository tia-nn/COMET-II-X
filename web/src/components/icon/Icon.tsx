import type { ReactNode } from "react";

// アイコンの土台。16px の線のアイコン（24 の座標で描き、色は文字の色に従う）。
// 飾りなので、読み上げからは外す（aria-hidden）。名前は横の文字か、使う側の aria-label で付ける。

export type IconProps = {
  /** 色や縮み方などを足すクラス（例: "shrink-0 text-gray-500"）。 */
  className?: string;
};

export function Icon({ className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}
