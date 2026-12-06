import { Button } from "#/components/common/Button";
import { SpeedSelect } from "#/components/header/SpeedSelect";
import { PauseIcon } from "#/components/icon/PauseIcon";
import { ResetIcon } from "#/components/icon/ResetIcon";
import { RunIcon } from "#/components/icon/RunIcon";
import { StepIcon } from "#/components/icon/StepIcon";
import type { Speed } from "#/sim/types";

// ヘッダーの実行の操作（リセット、ステップ、実行、一時停止、速さ）。
// どのボタンを押せるかは使う側が決めて渡す（viewModel/runControls.ts。docs/design/detail/frontend.md 3.3 節）。

export type ToolbarProps = {
  speed: Speed;
  onSpeedChange: (speed: Speed) => void;
  onReset: () => void;
  onStep: () => void;
  onRun: () => void;
  onPause: () => void;
  /** ステップを押せないとき true（コアが停止したときなど）。 */
  stepDisabled?: boolean;
  /** 実行を押せないとき true。 */
  runDisabled?: boolean;
  /** 一時停止を押せないとき true（実行中でないとき）。 */
  pauseDisabled?: boolean;
};

export function Toolbar(props: ToolbarProps) {
  return (
    <div role="toolbar" aria-label="実行の操作" className="flex flex-wrap items-center gap-1.5">
      <Button icon={<ResetIcon />} onClick={props.onReset}>
        リセット
      </Button>
      <span aria-hidden="true" className="mx-1 h-7 w-px bg-gray-200" />
      <Button variant="primary" icon={<StepIcon />} onClick={props.onStep} disabled={props.stepDisabled}>
        ステップ
      </Button>
      <Button icon={<RunIcon />} onClick={props.onRun} disabled={props.runDisabled}>
        実行
      </Button>
      <Button icon={<PauseIcon />} onClick={props.onPause} disabled={props.pauseDisabled}>
        一時停止
      </Button>
      <div className="ml-1.5">
        <SpeedSelect speed={props.speed} onChange={props.onSpeedChange} />
      </div>
    </div>
  );
}
