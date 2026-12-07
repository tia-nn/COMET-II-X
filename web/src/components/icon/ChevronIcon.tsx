import { Icon, type IconProps } from "#/components/icon/Icon";

// フォルダの開閉（右向き。開いているときは使う側で 90° 回す）
export function ChevronIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 6 6 6-6 6" />
    </Icon>
  );
}
