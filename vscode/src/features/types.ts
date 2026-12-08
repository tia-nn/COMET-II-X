// VS Code API に依存しない言語機能層・共通の位置と結果型。

export interface Position {
  /** 0 始まりの行番号。 */
  readonly line: number;
  /** 0 始まりの UTF-16 列位置。 */
  readonly character: number;
}

export interface Range {
  readonly start: Position;
  readonly end: Position;
}

export interface Location {
  readonly file: string;
  readonly range: Range;
}

export interface HoverResult {
  readonly markdown: string;
  readonly range?: Range;
}

export type CompletionKind = "instruction" | "directive" | "macro" | "register" | "control-register" | "label" | "parameter";

export interface CompletionCandidate {
  readonly label: string;
  readonly kind: CompletionKind;
  readonly detail?: string;
  readonly documentation?: string;
  readonly sortText?: string;
  /** 補完確定時に置き換える範囲（`&` 仮引数などの接頭辞重複防止用）。 */
  readonly replaceRange?: Range;
}

export type DocumentSymbolKind = "module" | "function" | "constant" | "variable" | "key";

export interface DocumentSymbolNode {
  readonly name: string;
  readonly detail: string;
  readonly kind: DocumentSymbolKind;
  readonly range: Range;
  readonly selectionRange: Range;
  readonly children: readonly DocumentSymbolNode[];
}

export interface FoldingSpan {
  readonly startLine: number;
  readonly endLine: number;
}
