import { FileInput } from "../common/FileInput";
import { InstructionCount } from "./InstructionCount";
import { type Status, StatusPill } from "./StatusPill";
import { Toolbar, type ToolbarProps } from "./Toolbar";

// 画面の上のヘッダー（画面のデザインの段階 1 のヘッダー）。
// 左から、名前、ファイルの欄、実行の操作。右に状態表示と実行した命令の数。
// 1 行に収まらない幅（wide 未満）では、実行の操作を 2 行目に回す（デザインの「ヘッダーの幅」）。
// 今は表示するものと操作を props で受け取る。SimView と SimActions につなぐのは、sim/ を作るとき
// （docs/design/frontend.md 4.2 節）。

export type HeaderProps = ToolbarProps & {
  /** 開いているファイルの名前。まだ何も開いていなければ undefined。 */
  fileName?: string;
  /** ファイルを開けなかったとき true。 */
  fileInvalid?: boolean;
  onSelectFile: (file: File) => void;
  status: Status;
  /** 実行した命令の数。 */
  executed: number;
};

export function Header({ fileName, fileInvalid, onSelectFile, status, executed, ...toolbar }: HeaderProps) {
  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3">
        {/* 名前だけを出す（「シミュレータ」はタブの題に任せる）。右の縦線でファイルの欄と区切る */}
        <div className="flex items-center gap-5 self-stretch">
          <span className="font-mono text-lg font-semibold tracking-wide">COMET II/X</span>
          <span aria-hidden="true" className="w-px self-stretch bg-gray-200" />
        </div>
        <FileInput fileName={fileName} invalid={fileInvalid} onSelect={onSelectFile} />
        {/* wide 未満では 2 行目に回す（右の状態表示を 1 行目に残すため、並びの最後にする） */}
        <div className="order-last basis-full wide:order-none wide:basis-auto">
          <Toolbar {...toolbar} />
        </div>
        <div className="ml-auto flex items-center gap-4">
          <StatusPill status={status} />
          <InstructionCount count={executed} />
        </div>
      </div>
    </header>
  );
}
