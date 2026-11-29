import { Button } from "../common/Button";
import { AssembleIcon } from "../icon/AssembleIcon";

// エディタの画面のアセンブルの操作（画面のデザインの段階 4a のヘッダー）。
// アセンブルの主ボタンと、その右にキーの組み合わせ（Ctrl+Enter）の案内を置く。
// キーを押したときの動きは、ここでは受け持たない（案内を出すだけ）。

export type AssembleToolbarProps = {
  onAssemble: () => void;
};

export function AssembleToolbar({ onAssemble }: AssembleToolbarProps) {
  return (
    <div role="toolbar" aria-label="アセンブルの操作" className="flex flex-wrap items-center gap-1.5">
      <Button variant="primary" icon={<AssembleIcon />} onClick={onAssemble} aria-keyshortcuts="Control+Enter">
        アセンブル
      </Button>
      <span className="ml-1.5 text-xs text-gray-500">Ctrl+Enter</span>
    </div>
  );
}
