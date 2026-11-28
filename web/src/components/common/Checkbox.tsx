import type { ReactNode } from "react";

// チェックボックス（画面のデザインの「コンポーネント集」の「入力と表示の欄」のチェック）。
// ディスプレイの「桁と行の目盛りを出す」のように、右に名前を付けた 16px の checkbox。
// 箱の見た目はブラウザのものを使う。

export type CheckboxProps = {
  /** 箱の右に出す名前。読み上げにも使う。 */
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

export function Checkbox({ label, checked, onChange }: CheckboxProps) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-gray-500">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="m-0 size-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      />
      {label}
    </label>
  );
}
