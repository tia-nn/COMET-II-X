import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { hexFileName } from "../../editor/sourceMarks";
import { useEditor } from "../../hooks/useEditor";
import { useSim } from "../../hooks/useSim";
import { imageLineAddresses, imageLines, imageWordValue, lastLineOfAddress } from "../../sim/image";
import { instructionLength } from "../../sim/instruction";
import { FileInput } from "./FileInput";
import { LoadFromEditorIcon } from "../icon/LoadFromEditorIcon";
import { IMAGE_LINE_HEIGHT, ImageLine } from "./ImageLine";

// イメージのパネル（画面のデザインの段階 3 の「イメージ（$readmemh）」）。
// 見出しの下にファイルの欄を置き、開いたファイルの名前と「開く」を出す（docs/design/frontend.md 4.5 節）。
// 「開く」の右に「エディタから読み込む」を置く（5.4 節）。EditorContext の EditorView からアセンブルの結果を読み、
// 押すとそのイメージを、ソースの名前の拡張子を .hex にした名前で SimActions.open に渡す。
// 今のソースにエラーがあるとき、書き換えた後まだアセンブルし直していないときは押せない。
// 開いたイメージの文字列を 1 行ずつ出し、行の左を押すとブレークポイントを置くか外す（docs/design/frontend.md 3.5 節）。
// - 行の番地は WebTools.imageLineAddresses で決める（docs/design/simulator.md 2.1 節）。同じ番地の行が複数あれば、
//   ブレークポイントの印と PR の強調はそのすべてに出る。
// - 箱の高さを決めて縦にスクロールする。PR が変わってその行が見えている範囲から出たら、
//   その行が上から 1/3 あたりに来るまでスクロールする（docs/design/frontend.md 4.5 節）。
// - その番地を書く最後の行の値が今のメモリと違えば、行に今の値を添える。後の行に上書きされた行は薄くする（4.5 節）。
//   比べるのは描くたびに、番地のある行の数だけ peekMemory で読む。
// - まだ何も開いていなければ、案内の文を出す。
// 値は SimContext の SimView から読み、開くとブレークポイントの切り替えは SimActions に渡す。中の行（ImageLine）は props で受け取る。

export function ImagePanel() {
  const { view, actions } = useSim();
  const text = view.getImageText();
  const PR = view.machine.getPR();
  const prLength = Math.max(1, instructionLength(view.machine.peekMemory(PR)));
  const breakpoints = view.getBreakpoints();
  const loadError = view.getLoadError();
  const scroller = useRef<HTMLDivElement>(null);
  const editor = useEditor().view;
  const editorImage = editor.isBuildStale() ? null : editor.getBuild().image;

  // 行と番地は、開いたイメージが変わったときだけ作り直す
  const lines = useMemo(() => (text === undefined ? [] : imageLines(text)), [text]);
  const addresses = useMemo(() => (text === undefined ? [] : imageLineAddresses(text)), [text]);
  const lastLine = useMemo(() => lastLineOfAddress(addresses), [addresses]);
  const values = useMemo(() => lines.map(imageWordValue), [lines]);
  const toggle = useCallback((address: number) => actions.toggleBreakpoint(address), [actions]);

  // PR の 1 ワード目の行（最初のもの）が見えていなければ、上から 1/3 あたりに来るまでスクロールする
  const prLine = addresses.indexOf(PR);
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
    <section aria-labelledby="image-heading" className="rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-200 px-3.5 py-2.5">
        <h2 id="image-heading" className="m-0 text-sm font-semibold text-gray-900">
          イメージ（$readmemh）
        </h2>
        <span className="text-xs text-gray-500">行の左をクリックでブレークポイント</span>
      </div>
      <div className="border-b border-gray-200 px-3.5 py-2.5">
        <FileInput
          fileName={loadError?.fileName ?? view.getFileName()}
          invalid={loadError !== undefined}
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
              if (editorImage !== null) actions.open(hexFileName(editor.getFileName()), editorImage);
            },
            disabled: editorImage === null,
            title: editorImage === null ? "ソースにエラーがあります" : undefined,
          }}
        />
      </div>
      {text === undefined ? (
        <p className="m-0 px-3.5 py-3 text-sm text-gray-400">ファイルを開くと、ここに $readmemh の中身が出ます。</p>
      ) : (
        <div ref={scroller} className="max-h-120 overflow-auto py-1.5">
          {/* 長い行は折り返さず、横にスクロールする */}
          <div className="w-max min-w-full">
            {lines.map((line, i) => {
              const address = addresses[i] ?? -1;
              const pr = address >= 0 && ((address - PR) & 0xffff) < prLength;
              const overwritten = address >= 0 && lastLine.get(address) !== i;
              const memory = address >= 0 && !overwritten ? view.machine.peekMemory(address) : undefined;
              const current = memory !== undefined && memory !== values[i] ? memory : undefined;
              return (
                <ImageLine
                  key={i}
                  no={i + 1}
                  text={line}
                  address={address}
                  pr={pr}
                  prFirst={address === PR}
                  breakpoint={address >= 0 && breakpoints.has(address)}
                  current={current}
                  overwritten={overwritten}
                  onToggleBreakpoint={toggle}
                />
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
