import { twMerge } from "tailwind-merge";
import { hexWord } from "../../sim/format";

// メモリの 1 ワードの値（画面のデザインの「コンポーネント集」の「メモリのセル」）。
// メモリのダンプとスタックで使う。強調は枠と地の 2 つに分ける（docs/design/frontend.md 1.4 節）。
// - 枠: PR の命令と SP の番地は blue-600。それ以外で直前の書き込みなら orange-700。
// - 地と文字: 「PR へ」「SP へ」で追っているレジスタの番地なら blue。それ以外で直前の書き込みなら orange。
// - ベクタ表（段階 2 から）は、ほかのどの強調でもないときだけ、地を blue-50 にし、0 でない値を blue-900 にする（優先がいちばん低い）。
// - どれでもなく値が 0 なら、文字を薄くする。
// - label（そのワードを指すレジスタの名前。例: "PR"、"PR SP"、"VTB"）があれば、枠の左上に小さく載せる。

/** ワードの強調。 */
export type WordMarks = {
  /** PR の命令か、SP の番地。 */
  register?: boolean;
  /** 「PR へ」「SP へ」で追っているレジスタの番地。 */
  focused?: boolean;
  /** 直前の書き込み。 */
  written?: boolean;
  /** ベクタ表（VTB から 16 ワード）のワード。 */
  vector?: boolean;
  /** そのワードを指すレジスタの名前。枠の左上に載せる。 */
  label?: string;
};

export type MemoryWordProps = WordMarks & {
  value: number;
};

export function MemoryWord({ value, register = false, focused = false, written = false, vector = false, label }: MemoryWordProps) {
  return (
    <span
      className={twMerge(
        "relative block rounded-sm border border-transparent px-1 py-0.5 text-center font-mono text-sm",
        value === 0 && "text-gray-400",
        // ベクタ表: ほかの強調と重なったら、そちらの見た目だけにする
        vector && !register && !focused && !written && twMerge("bg-blue-50", value !== 0 && "font-medium text-blue-900"),
        // 地と文字: 追っているレジスタが、直前の書き込みに勝つ
        written && "border-orange-700 bg-orange-50 font-semibold text-orange-900",
        focused && "bg-blue-50 font-semibold text-blue-900",
        // 枠: PR と SP は、直前の書き込みでも青
        register && "border-blue-600",
      )}
    >
      {label !== undefined && (
        // 枠の線に重ねる（地を白にして線を切る）。text-xs を 3/4 に縮めて小さくする
        <span className="absolute -top-1.5 left-0.5 origin-top-left scale-75 bg-white px-0.5 text-xs leading-none font-semibold text-blue-600">
          {label}
        </span>
      )}
      {hexWord(value)}
    </span>
  );
}
