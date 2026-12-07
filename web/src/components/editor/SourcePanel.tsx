import { type RefObject, useMemo, useState } from "react";
import { Checkbox } from "#/components/common/Checkbox";
import { Panel } from "#/components/common/Panel";
import { Select } from "#/components/common/Select";
import { AssembleBadge, type AssembleStatus } from "#/components/editor/AssembleBadge";
import { ProblemList } from "#/components/editor/ProblemList";
import { type SourceCursor, SourceEditor, type SourceEditorHandle } from "#/components/editor/SourceEditor";
import { SourceStatusBar } from "#/components/editor/SourceStatusBar";
import type { Casl2xResult } from "#/core/index";
import { baseName, parentOf } from "#/editor/projectPath";
import { instructionWord } from "#/editor/sourceMarks";
import { useEditor } from "#/hooks/useEditor";

// ソースのパネル（画面のデザインの段階 4b の「ソース」。docs/design/basic/frontend.md 3.5 節）。
// 見出しの行（選んでいるファイルのパス、アセンブルの結果の印、タブの幅、番地を出す）、ソースの編集、状態の行、問題の一覧を縦に並べる。
// - プロジェクトとアセンブルの結果は EditorContext の EditorView から読み、書き換えは EditorActions.setSource に渡す。
// - 編集の部分と見出しの印は、選んでいるファイルのもの。問題の一覧は、すべてのファイルのもの
//   （リンクの結果の errors の後に、リンクしないファイルの errors）。
// - ファイルが 1 つもないときは、編集の部分の代わりに案内の文を出す。
// - タブの幅（4 か 8。初めは 8）と「番地を出す」（初めは入れる）は、ここの useState に持ち、保存しない。どのファイルにも同じに掛ける。
// - 高さは置いた場所に合わせ、ソースの編集の部分の中でスクロールする。問題の一覧はその下に置く。
// - 「ファイルと行と桁へ移る」関数は SourceEditor が ref で出す。ref はエディタの画面の外側の部品から受け取り、
//   ラベルの表と分け合う（detail/frontend.md 4.2 節）。

const TAB_SIZES = [
  { value: "4", label: "4" },
  { value: "8", label: "8" },
] as const;

type TabSize = (typeof TAB_SIZES)[number]["value"];

export type SourcePanelProps = {
  /** SourceEditor の操作を入れる ref。 */
  editorRef: RefObject<SourceEditorHandle | null>;
  /** エディタの画面が表示されているか。hidden から戻ったときに計測し直すために使う。 */
  active?: boolean;
};

export function SourcePanel({ editorRef, active = true }: SourcePanelProps) {
  const { view, actions } = useEditor();
  const selected = view.getSelected();
  const files = view.getFiles();
  const linkOrder = view.getLinkOrder();
  const build = view.getBuild();
  const unlinkedErrors = view.getUnlinkedErrors();
  const [tabSize, setTabSize] = useState<TabSize>("8");
  const [showAddress, setShowAddress] = useState(true);
  const [cursor, setCursor] = useState<SourceCursor>({ line: 1, column: 1, lines: 1 });

  // すべてのファイルのエラー: リンクの結果の後に、リンクしないファイルのもの（ツリーの並び）
  const errors = useMemo(() => [...build.errors, ...unlinkedErrors], [build, unlinkedErrors]);
  // 編集の部分に渡す結果。印は errors のうち選んでいるファイルのものから作る
  const shownBuild = useMemo<Casl2xResult>(() => ({ ...build, errors }), [build, errors]);
  // 選んでいるファイルの印: そのファイルのアセンブルのエラーの数。リンクのエラーは数えない
  const status = useMemo<AssembleStatus>(() => {
    const count = errors.filter((e) => e.file === selected && e.stage === "assemble").length;
    return count > 0 ? { kind: "error", count } : { kind: "ok" };
  }, [errors, selected]);

  return (
    <Panel
      title="ソース"
      className="flex h-full min-h-0 min-w-0 flex-[999_1_560px] flex-col overflow-hidden"
      actions={
        <>
          {selected !== undefined && (
            <>
              <SelectedPath path={selected} />
              <AssembleBadge status={status} />
            </>
          )}
          <div className="ml-auto flex items-center gap-4">
            <Select size="sm" label="タブの幅" options={TAB_SIZES} value={tabSize} onChange={setTabSize} />
            <Checkbox label="番地を出す" checked={showAddress} onChange={setShowAddress} />
          </div>
        </>
      }
    >
      {selected === undefined ? (
        <p className="m-0 min-h-40 flex-1 px-3.5 py-3 text-sm text-gray-500">ファイルがありません。ファイルのツリーで新しいファイルを作ってください。</p>
      ) : (
        <>
          <div className="min-h-40 flex-1">
            <SourceEditor
              ref={editorRef}
              path={selected}
              files={files}
              sourceOf={(path) => view.getSource(path)}
              build={shownBuild}
              buildStale={view.isBuildStale()}
              showAddress={showAddress}
              linked={linkOrder.includes(selected)}
              tabSize={Number(tabSize)}
              active={active}
              onChange={(path, source) => actions.setSource(path, source)}
              onCursorChange={setCursor}
              onSelect={(path) => actions.select(path)}
            />
          </div>
          <SourceStatusBar line={cursor.line} column={cursor.column} lines={cursor.lines} />
        </>
      )}
      <ProblemList
        errors={errors}
        selected={selected}
        cursorLine={cursor.line}
        instructionAt={(file, line) => instructionWord(view.getSource(file).split("\n")[line - 1] ?? "")}
        onGoTo={(file, line, column) => editorRef.current?.goTo(file, line, column)}
      />
    </Panel>
  );
}

/** 見出しの、選んでいるファイルのパス。フォルダの部分は gray-500、ファイルの名前は太字。 */
function SelectedPath({ path }: { path: string }) {
  const folder = parentOf(path);
  return (
    <span className="min-w-0 truncate font-mono text-sm" title={path}>
      {folder !== "" && <span className="text-gray-500">{folder}/</span>}
      <span className="font-semibold text-gray-900">{baseName(path)}</span>
    </span>
  );
}
