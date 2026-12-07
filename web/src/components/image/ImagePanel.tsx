import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { Panel } from "#/components/common/Panel";
import { LoadFromEditorIcon } from "#/components/icon/LoadFromEditorIcon";
import { FileInput } from "#/components/image/FileInput";
import { IMAGE_LINE_HEIGHT, ImageLine } from "#/components/image/ImageLine";
import { imageFileName } from "#/editor/EditorController";
import { useEditor } from "#/hooks/useEditor";
import { useSim } from "#/hooks/useSim";
import { imageIndex, imagePanelViewModel } from "#/viewModel/imagePanel";

// イメージのパネル（画面のデザインの段階 3 の「イメージ（$readmemh）」）。
// 見出しの下にファイルの欄を置き、開いたファイルの名前と「開く」を出す（docs/design/basic/frontend.md 2.5 節）。
// 「開く」の右に「エディタから読み込む」を置く（5.4 節）。EditorContext の EditorView からアセンブルの結果を読み、
// 押すとそのイメージを、ソースの名前の拡張子を .hex にした名前で SimActions.open に渡す。
// 今のソースにエラーがあるとき、書き換えた後まだアセンブルし直していないときは押せない。
// 開いたイメージの文字列を 1 行ずつ出し、行の左を押すとブレークポイントを置くか外す（docs/design/detail/frontend.md 3.5 節）。
// - 行ごとの強調（PR、ブレークポイント、今の値、上書き）は viewModel/imagePanel.ts で決める。
//   行と番地（imageIndex）は、開いたイメージが変わったときだけ作り直す。
// - 箱の高さを決めて縦にスクロールする。PR が変わってその行が見えている範囲から出たら、
//   その行が上から 1/3 あたりに来るまでスクロールする（docs/design/basic/frontend.md 2.5 節）。
// - まだ何も開いていなければ、案内の文を出す。
// 値は SimContext の SimView から読み、開くとブレークポイントの切り替えは SimActions に渡す。中の行（ImageLine）は props で受け取る。

export function ImagePanel() {
  const { view, actions } = useSim();
  const text = view.getImageText();
  const scroller = useRef<HTMLDivElement>(null);
  const editor = useEditor().view;
  const editorImage = editor.isBuildStale() ? null : editor.getBuild().image;

  // 行と番地は、開いたイメージが変わったときだけ作り直す
  const index = useMemo(() => imageIndex(text), [text]);
  const vm = imagePanelViewModel(view, index);
  const toggle = useCallback((address: number) => actions.toggleBreakpoint(address), [actions]);

  // PR の 1 ワード目の行（最初のもの）が見えていなければ、上から 1/3 あたりに来るまでスクロールする
  const prLine = vm.prLine;
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box === null || prLine < 0) {
      return;
    }
    const top = prLine * IMAGE_LINE_HEIGHT;
    if (top < box.scrollTop || top + IMAGE_LINE_HEIGHT > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - Math.floor(box.clientHeight / 3);
    }
  }, [prLine]);

  return (
    <Panel title="イメージ（$readmemh）" note="行の左をクリックでブレークポイント" headerClassName="flex-nowrap justify-between">
      <div className="border-b border-gray-200 px-3.5 py-2.5">
        <FileInput
          fileName={vm.fileName}
          invalid={vm.invalid}
          onSelect={(file) => {
            file.text().then(
              (text) => actions.open(file.name, text),
              (e: unknown) => console.error(e),
            );
          }}
          extraButton={{
            label: "エディタから読み込む",
            icon: <LoadFromEditorIcon />,
            onClick: () => {
              if (editorImage !== null) actions.open(imageFileName(editor.getProjectName()), editorImage);
            },
            disabled: editorImage === null,
            title: editorImage === null ? "ソースにエラーがあります" : undefined,
          }}
        />
      </div>
      {!vm.opened ? (
        <p className="m-0 px-3.5 py-3 text-sm text-gray-400">ファイルを開くと、ここに $readmemh の中身が出ます。</p>
      ) : (
        <div ref={scroller} className="max-h-120 overflow-auto py-1.5">
          {/* 長い行は折り返さず、横にスクロールする */}
          <div className="w-max min-w-full">
            {vm.lines.map((line) => (
              <ImageLine key={line.no} {...line} onToggleBreakpoint={toggle} />
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}
