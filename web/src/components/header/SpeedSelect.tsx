import { Select } from "#/components/common/Select";

// ヘッダーの「速さ」（docs/design/frontend.md 3.2 節）。10 命令/秒、1,000 命令/秒、最大の 3 つから選ぶ。

export type Speed = "10" | "1000" | "max";

const options = [
  { value: "10", label: "10 命令/秒" },
  { value: "1000", label: "1,000 命令/秒" },
  { value: "max", label: "最大" },
] as const;

export type SpeedSelectProps = {
  speed: Speed;
  onChange: (speed: Speed) => void;
};

export function SpeedSelect({ speed, onChange }: SpeedSelectProps) {
  return <Select label="速さ" options={options} value={speed} onChange={onChange} />;
}
