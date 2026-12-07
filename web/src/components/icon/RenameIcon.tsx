import { Icon, type IconProps } from "#/components/icon/Icon";

// 名前の変更（鉛筆）
export function RenameIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </Icon>
  );
}
