import { Icon, type IconProps } from "./Icon";

// アセンブル（コードの山括弧）
export function AssembleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m8 7-5 5 5 5" />
      <path d="m16 7 5 5-5 5" />
      <path d="m14 4-4 16" />
    </Icon>
  );
}
