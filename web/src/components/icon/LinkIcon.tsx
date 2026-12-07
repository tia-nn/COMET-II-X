import { Icon, type IconProps } from "#/components/icon/Icon";

// リンクの順に加える（+）
export function LinkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Icon>
  );
}
