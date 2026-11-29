// メモリのパネルの右上の、強調の凡例（PR の命令、SP、直前の書き込み、ベクタ表）。
// PR と SP は枠だけで示す。「PR へ」「SP へ」で追っているときに地も青になることは、ボタンの押された見た目で分かるので出さない。

export function MemoryLegend() {
  return (
    <div className="flex gap-3 text-xs text-gray-500">
      <span className="flex items-center gap-1">
        <span aria-hidden="true" className="size-2.5 rounded-xs border border-blue-600" />
        PR の命令
      </span>
      <span className="flex items-center gap-1">
        <span aria-hidden="true" className="size-2.5 rounded-xs border border-blue-600" />
        SP
      </span>
      <span className="flex items-center gap-1">
        <span aria-hidden="true" className="size-2.5 rounded-xs border border-orange-700 bg-orange-50" />
        直前の書き込み
      </span>
      <span className="flex items-center gap-1">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-blue-50" />
        ベクタ表
      </span>
    </div>
  );
}
