import { Panel } from "#/components/common/Panel";
import { AssembledImage } from "#/components/editor/AssembledImage";
import { DownloadIcon } from "#/components/icon/DownloadIcon";
import { imageFileName } from "#/editor/EditorController";
import { useEditor } from "#/hooks/useEditor";

// エディタの画面のイメージのパネル（画面のデザインの段階 4a の「イメージ（$readmemh）」）。docs/design/basic/frontend.md 3.7 節。
// - 見出しに、プロジェクトの名前に .hex を付けた名前を出す。
// - 今の結果（EditorView.getBuild()）の image を 1 行ずつ出す。書き換えてからアセンブルし直すまでは、前の結果のまま。
//   エラーがあるとき（image が null）は、イメージの代わりに案内の文を出す。
// - 下の段に「名前 をダウンロード」のボタンと 2 つの手順を置く。ボタンは EditorActions.downloadImage を呼ぶ。
//   エラーがあるとき、書き換えた後まだアセンブルし直していないときは押せない（実行の画面の「エディタから読み込む」と同じ。5.4 節）。

const STEPS = ["エラーのないソースにする。書き換えると自動でアセンブルする", "実行の画面に切り替え、ファイルの欄の「エディタから読み込む」を押す"];

export function AssembledImagePanel() {
  const { view, actions } = useEditor();
  const image = view.getBuild().image;
  const hexName = imageFileName(view.getProjectName());
  const disabled = image === null || view.isBuildStale();

  return (
    <Panel title="イメージ（$readmemh）" note={hexName} headerClassName="gap-x-3">
      {image === null ? (
        <p className="m-0 p-3.5 text-sm text-gray-500">エラーがあるので、イメージを出していません。エラーを直すと、ここに出ます。</p>
      ) : (
        <AssembledImage image={image} />
      )}
      <div className="flex flex-col gap-2.5 rounded-b-lg border-t border-gray-200 bg-gray-50 px-3.5 pt-3 pb-3.5">
        <button
          type="button"
          disabled={disabled}
          title={disabled ? "ソースにエラーがあります" : undefined}
          onClick={() => actions.downloadImage()}
          className={
            // デザインの「ダウンロード」: 白の地に blue-600 の枠、文字 blue-800。押せないときは gray-100 / 枠 gray-200 / 文字 gray-400
            "flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-blue-600 bg-white px-4 font-sans text-sm font-semibold text-blue-800 " +
            "enabled:hover:bg-blue-50 enabled:active:bg-blue-100 " +
            "disabled:cursor-default disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400 " +
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          }
        >
          <DownloadIcon className="shrink-0" />
          <span className="min-w-0 truncate">{hexName} をダウンロード</span>
        </button>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-xs leading-normal text-gray-500">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-2">
              <span className="flex size-4.5 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white font-mono text-[11px] font-semibold text-gray-700">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
