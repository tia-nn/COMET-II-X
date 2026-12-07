import { Icon, type IconProps } from "#/components/icon/Icon";

// リンクの順で上へ（上向きの山）
export function MoveUpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 15 6-6 6 6" />
    </Icon>
  );
}
