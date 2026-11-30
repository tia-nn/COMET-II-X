import { Icon, type IconProps } from "#/components/icon/Icon";

// エディタの画面（長さの違う 3 本の行。ヘッダーの画面の切り替え）
export function EditorScreenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 6h16" />
      <path d="M4 12h10" />
      <path d="M4 18h13" />
    </Icon>
  );
}
