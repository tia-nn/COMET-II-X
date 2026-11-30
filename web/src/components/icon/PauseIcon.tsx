import { Icon, type IconProps } from "#/components/icon/Icon";

// 一時停止（縦の 2 本の線）
export function PauseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 5v14" />
      <path d="M16 5v14" />
    </Icon>
  );
}
