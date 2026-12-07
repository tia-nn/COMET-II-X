import { type RefObject, useMemo } from "react";
import { Panel } from "#/components/common/Panel";
import { LabelTable } from "#/components/editor/LabelTable";
import type { SourceEditorHandle } from "#/components/editor/SourceEditor";
import { labelGroups } from "#/editor/labelTable";
import { useEditor } from "#/hooks/useEditor";

// ラベルの表のパネル（画面のデザインの段階 4b の「ラベル」）。docs/design/basic/frontend.md 3.6 節。
// - 今のリンクの結果（EditorView.getBuild()）の labels を、programs ごとにまとめて表にする。書き換えてからアセンブルし直すまでは、前の結果のまま。
// - 行を押すと、定義したファイルを選び、定義の行の頭にカーソルを置き、エディタにフォーカスを移す。
//   「行と桁へ移る」関数は SourceEditor が ref で出し、ソースのパネルと分け合う（detail/frontend.md 4.2 節）。
// - エラーがあるとき（image が null）は、表の代わりに案内の文を出す。

export type LabelPanelProps = {
  /** SourceEditor の操作が入った ref。 */
  editorRef: RefObject<SourceEditorHandle | null>;
};

export function LabelPanel({ editorRef }: LabelPanelProps) {
  const build = useEditor().view.getBuild();
  const groups = useMemo(() => labelGroups(build.programs, build.labels), [build]);

  return (
    <Panel title="ラベル" note="クリックで定義の行へ" headerClassName="justify-between">
      {build.image === null ? (
        <p className="m-0 p-3.5 text-sm text-gray-500">エラーを直すと、ここにラベルと番地が出ます。</p>
      ) : (
        <LabelTable groups={groups} onGoTo={(row) => editorRef.current?.goTo(row.file, row.line, 1)} />
      )}
    </Panel>
  );
}
