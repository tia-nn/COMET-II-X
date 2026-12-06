import { twMerge } from "tailwind-merge";
import { hexWord } from "#/viewModel/format";

// 装置レジスタ（画面のデザインの「値の一覧（スタック、装置レジスタ）」の装置レジスタ）。
// 番地、読んだ値、説明を 1 行ずつ並べる。段階 3 はタイマー（0xFF00）と電源（0xFF01）。
// 最新のステップで命令が書いた装置レジスタは、値を直前の書き込みの見た目（メモリのダンプ、スタックと同じ色）にする（docs/design/basic/frontend.md 2.3 節）。
// 値が 0 でも薄くしない（ダンプと違い、装置レジスタの 0 は意味のある値のため。デザインのとおり）。
// 段階 3 から、下に割り込みの要求を、ベクタ番号、原因、あり / なしの順に並べる（docs/design/basic/frontend.md 2.3 節）。
// 並べるのは使う側が決める（viewModel/memoryPanel.ts。出ている要求と、最新のステップで受け付けた要求）。受け付けて下りた要求（なし）は、行全体を薄くする。

/** 装置レジスタの 1 行。value は命令が読むのと同じ値。 */
export type DeviceRegister = {
  address: number;
  value: number;
  note: string;
  /** 最新のステップで命令が書いたか。 */
  written?: boolean;
};

/** 割り込みの要求の 1 行。 */
export type InterruptRequest = {
  vector: number;
  /** 原因（「タイマー」など）。 */
  name: string;
  /** 要求が出ているか。false なら、最新のステップで受け付けて下りた要求。 */
  requested: boolean;
};

export type DeviceRegistersProps = {
  devices: readonly DeviceRegister[];
  /** 割り込みの要求。undefined なら見出しごと出さない。空なら「要求は出ていません。」と出す。 */
  interrupts?: readonly InterruptRequest[];
};

export function DeviceRegisters({ devices, interrupts }: DeviceRegistersProps) {
  return (
    <div>
      <h3 className="m-0 mb-1.5 text-sm font-semibold text-gray-900">装置レジスタ</h3>
      {/* 大きさはスタックに揃える */}
      {devices.map((device) => (
        <div key={device.address} className="flex items-baseline gap-3 py-1 text-sm">
          <span className="font-mono font-medium text-gray-500">{hexWord(device.address)}</span>
          {/* 地の余白の分だけ外へ広げ、強調しても値の位置を変えない。枠は場所を取らない ring で描く */}
          <span
            className={twMerge(
              "-mx-1 rounded-sm px-1 font-mono text-gray-900",
              device.written && "bg-orange-50 font-semibold text-orange-900 ring-1 ring-orange-700",
            )}
          >
            {hexWord(device.value)}
          </span>
          <span className="text-gray-500">{device.note}</span>
        </div>
      ))}
      {interrupts !== undefined && (
        <>
          <h3 className="m-0 mt-3 mb-1.5 text-xs font-semibold text-gray-900">割り込みの要求</h3>
          {interrupts.length === 0 ? (
            <p className="m-0 text-xs text-gray-400">要求は出ていません。</p>
          ) : (
            <div className="grid grid-cols-[auto_auto_1fr] items-baseline gap-x-3 gap-y-1 text-xs">
              {interrupts.map((irq) => (
                <div key={irq.vector} className={twMerge("contents text-gray-900", !irq.requested && "text-gray-400")}>
                  <span className={twMerge("font-mono text-gray-500", !irq.requested && "text-gray-400")}>{irq.vector}</span>
                  <span>{irq.name}</span>
                  <span>{irq.requested ? "あり" : "なし"}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
