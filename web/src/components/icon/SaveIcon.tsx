import { Icon, type IconProps } from "#/components/icon/Icon";

// 保存（下向きの矢印）
export function SaveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </Icon>
  );
}
