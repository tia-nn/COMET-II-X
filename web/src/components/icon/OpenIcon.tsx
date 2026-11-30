import { Icon, type IconProps } from "#/components/icon/Icon";

// 開く（上向きの矢印）
export function OpenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 15V3" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 21h14" />
    </Icon>
  );
}
