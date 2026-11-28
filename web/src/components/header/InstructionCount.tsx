// ヘッダーの右の「実行した命令」の数（画面のデザインの「入力と表示の欄」の数の表示）。
// 3 桁ごとにコンマで区切る（12,480 のように。デザインの状態表示の説明と同じ書き方）。

export type InstructionCountProps = {
  count: number;
};

export function InstructionCount({ count }: InstructionCountProps) {
  return (
    <div className="text-right leading-tight">
      <div className="text-xs text-gray-500">実行した命令</div>
      <div className="font-mono text-base font-semibold">{count.toLocaleString("en-US")}</div>
    </div>
  );
}
