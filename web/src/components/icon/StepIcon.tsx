import { Icon, type IconProps } from "#/components/icon/Icon";

// ステップ（縦の線と右向きの三角）
export function StepIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 5v14" />
      <path d="m10 5 9 7-9 7z" />
    </Icon>
  );
}
