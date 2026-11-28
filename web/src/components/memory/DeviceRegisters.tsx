import { hexWord } from "../../sim/format";

// 装置レジスタ（画面のデザインの「値の一覧（スタック、装置レジスタ）」の装置レジスタ）。
// 番地、読んだ値、説明を 1 行ずつ並べる。段階 1 は電源（0xFF01）だけ。

/** 装置レジスタの 1 行。value は命令が読むのと同じ値。 */
export type DeviceRegister = { address: number; value: number; note: string };

export type DeviceRegistersProps = {
  devices: readonly DeviceRegister[];
};

export function DeviceRegisters({ devices }: DeviceRegistersProps) {
  return (
    <div>
      <h3 className="m-0 mb-1.5 text-sm font-semibold text-gray-900">装置レジスタ</h3>
      {/* 大きさはスタックに揃える */}
      {devices.map((device) => (
        <div key={device.address} className="flex items-baseline gap-3 py-1 text-sm">
          <span className="font-mono font-medium text-gray-500">{hexWord(device.address)}</span>
          <span className="font-mono text-gray-900">{hexWord(device.value)}</span>
          <span className="text-gray-500">{device.note}</span>
        </div>
      ))}
    </div>
  );
}
