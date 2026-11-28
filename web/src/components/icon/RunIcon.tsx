import { Icon, type IconProps } from "./Icon";

// 実行（右向きの三角）
export function RunIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m7 4 13 8-13 8z" />
    </Icon>
  );
}
