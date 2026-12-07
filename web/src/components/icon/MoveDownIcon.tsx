import { Icon, type IconProps } from "#/components/icon/Icon";

// リンクの順で下へ（下向きの山）
export function MoveDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  );
}
