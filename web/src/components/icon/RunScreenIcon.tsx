import { Icon, type IconProps } from "#/components/icon/Icon";

// 実行の画面（CPU のチップ。ヘッダーの画面の切り替え）
export function RunScreenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="5" y="5" width="14" height="14" rx="2" />
      <path d="M9 1v4" />
      <path d="M15 1v4" />
      <path d="M9 19v4" />
      <path d="M15 19v4" />
      <path d="M1 9h4" />
      <path d="M1 15h4" />
      <path d="M19 9h4" />
      <path d="M19 15h4" />
    </Icon>
  );
}
