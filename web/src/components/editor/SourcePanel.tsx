import { type RefObject, useMemo, useState } from "react";
import { useEditor } from "../../hooks/useEditor";
import { imageWordCount, instructionWord } from "../../editor/sourceMarks";
import { Checkbox } from "../common/Checkbox";
import { Select } from "../common/Select";
import { type AssembleStatus, AssembleBadge } from "./AssembleBadge";
import { ProblemList } from "./ProblemList";
import { type SourceCursor, SourceEditor, type SourceEditorHandle } from "./SourceEditor";
import { SourceStatusBar } from "./SourceStatusBar";

// ソースのパネル（画面のデザインの段階 4a の「ソース」。docs/design/frontend.md 5.5 節）。
// 見出しの行（アセンブルの結果の印、タブの幅、番地を出す）、ソースの編集、状態の行、問題の一覧を縦に並べる。
// - ソースとアセンブルの結果は EditorContext の EditorView から読み、書き換えは EditorActions.setSource に渡す。
// - タブの幅（4 か 8。初めは 8）と「番地を出す」（初めは入れる）は、ここの useState に持ち、保存しない。
// - 高さは置いた場所に合わせ、ソースの編集の部分の中でスクロールする。問題の一覧はその下に置く。
// - 「行と桁へ移る」関数は SourceEditor が ref で出す。ref はエディタの画面の外側の部品から受け取り、
//   ラベルの表と分け合う（5.5 節）。

const TAB_SIZES = [
  { value: "4", label: "4" },
  { value: "8", label: "8" },
] as const;

type TabSize = (typeof TAB_SIZES)[number]["value"];

export type SourcePanelProps = {
  /** SourceEditor の操作を入れる ref。 */
  editorRef: RefObject<SourceEditorHandle | null>;
};

export function SourcePanel({ editorRef }: SourcePanelProps) {
  const { view, actions } = useEditor();
  const source = view.getSource();
  const fileName = view.getFileName();
  const build = view.getBuild();
  const [tabSize, setTabSize] = useState<TabSize>("8");
  const [showAddress, setShowAddress] = useState(true);
  const [cursor, setCursor] = useState<SourceCursor>({ line: 1, column: 1, lines: 1 });

  const status = useMemo<AssembleStatus>(
    () => (build.image === null ? { kind: "error", count: build.errors.length } : { kind: "ok", words: imageWordCount(build.image) }),
    [build],
  );
  const sourceLines = useMemo(() => source.split("\n"), [source]);

  return (
    <section aria-labelledby="source-heading" className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-200 px-3.5 py-2.5">
        <h2 id="source-heading" className="m-0 text-sm font-semibold text-gray-900">
          ソース
        </h2>
        <AssembleBadge status={status} />
        <div className="ml-auto flex items-center gap-4">
          <Select size="sm" label="タブの幅" options={TAB_SIZES} value={tabSize} onChange={setTabSize} />
          <Checkbox label="番地を出す" checked={showAddress} onChange={setShowAddress} />
        </div>
      </div>
      <div className="min-h-40 flex-1">
        <SourceEditor
          ref={editorRef}
          source={source}
          fileName={fileName}
          build={build}
          buildStale={view.isBuildStale()}
          showAddress={showAddress}
          tabSize={Number(tabSize)}
          onChange={(s) => actions.setSource(s)}
          onCursorChange={setCursor}
        />
      </div>
      <SourceStatusBar line={cursor.line} column={cursor.column} lines={cursor.lines} />
      <ProblemList
        errors={build.errors}
        fileName={fileName}
        cursorLine={cursor.line}
        instructionAt={(line) => instructionWord(sourceLines[line - 1] ?? "")}
        onGoTo={(line, column) => editorRef.current?.goTo(line, column)}
      />
    </section>
  );
}
