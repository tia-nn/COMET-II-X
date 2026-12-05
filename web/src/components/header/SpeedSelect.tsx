import { Select } from "#/components/common/Select";
import type { Speed } from "#/sim/types";

// ヘッダーの「速さ」。1 命令/秒、5 命令/秒、10 命令/秒、最大の 4 つから選ぶ。
// 選ぶ欄は文字列しか持てないので、値を文字列にして渡し、選ばれたら Speed に戻す。

const options = [
  { value: "1", label: "1 命令/秒" },
  { value: "5", label: "5 命令/秒" },
  { value: "10", label: "10 命令/秒" },
  { value: "max", label: "最大" },
] as const;

type SpeedOption = (typeof options)[number]["value"];

function toSpeed(value: SpeedOption): Speed {
  return value === "max" ? "max" : (Number(value) as 1 | 5 | 10);
}

export type SpeedSelectProps = {
  speed: Speed;
  onChange: (speed: Speed) => void;
};

export function SpeedSelect({ speed, onChange }: SpeedSelectProps) {
  return <Select label="速さ" options={options} value={String(speed) as SpeedOption} onChange={(value) => onChange(toSpeed(value))} />;
}
