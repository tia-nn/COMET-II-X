import type { InputHTMLAttributes, ReactNode } from "react";
import { twMerge } from "tailwind-merge";

// 文字の入力欄（画面のデザインの「コンポーネント集」の「入力と表示の欄」の番地の欄）。高さ 32px。
// 左に名前を付けた input。値の解釈はしない。読めない値のときは、使う側が invalid を渡す
// （docs/design/basic/frontend.md 2.3 節。誤りは orange-700 の枠と orange-50 の地）。

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "className"> & {
  /** 欄の左に出す名前（例: 「番地」）。読み上げにも使う。 */
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  /** 値が読めないとき true。aria-invalid に出す。 */
  invalid?: boolean;
  /** 等幅の書体にする（番地のような 16 進の値）。 */
  mono?: boolean;
  /** 欄の幅などを足すクラス（例: "w-16"）。 */
  className?: string;
};

export function TextInput({ label, value, onChange, invalid = false, mono = false, className, ...rest }: TextInputProps) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-gray-500">
      {label}
      <input
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        aria-invalid={invalid}
        className={twMerge(
          // 大きさ
          "h-8 px-2",
          // 文字
          "text-sm",
          mono ? "font-mono" : "font-sans",
          // 見た目
          "rounded-md border border-gray-300 bg-white text-gray-900",
          // 誤り
          "aria-invalid:border-orange-700 aria-invalid:bg-orange-50",
          // フォーカス
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
          className,
        )}
        {...rest}
      />
    </label>
  );
}
