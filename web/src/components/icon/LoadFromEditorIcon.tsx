import { Icon, type IconProps } from "#/components/icon/Icon";

// エディタから読み込む（右向きの矢印が縦の線に入る）
export function LoadFromEditorIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 12h12" />
      <path d="m11 8 4 4-4 4" />
      <path d="M20 4v16" />
    </Icon>
  );
}
