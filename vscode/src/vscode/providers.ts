// VS Code の各種言語機能プロバイダ（Hover, Completion, Definition, References, DocumentSymbol, FoldingRange）。

import * as vscode from "vscode";
import { getCompletions } from "#/features/completion";
import { getHover } from "#/features/hover";
import { getDefinition, getDocumentSymbols, getFoldingRanges, getReferences } from "#/features/navigation";
import type { CompletionKind, DocumentSymbolKind, DocumentSymbolNode, Range } from "#/features/types";
import type { DiagnosticService } from "#/vscode/diagnosticService";

function toVscodeRange(r: Range): vscode.Range {
  return new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character);
}

function toVscodeCompletionKind(kind: CompletionKind): vscode.CompletionItemKind {
  switch (kind) {
    case "instruction":
    case "directive":
      return vscode.CompletionItemKind.Keyword;
    case "macro":
      return vscode.CompletionItemKind.Function;
    case "register":
    case "control-register":
    case "parameter":
      return vscode.CompletionItemKind.Variable;
    case "label":
      return vscode.CompletionItemKind.Reference;
  }
}

function toVscodeSymbolKind(kind: DocumentSymbolKind): vscode.SymbolKind {
  switch (kind) {
    case "module":
      return vscode.SymbolKind.Module;
    case "function":
      return vscode.SymbolKind.Function;
    case "constant":
      return vscode.SymbolKind.Constant;
    case "variable":
      return vscode.SymbolKind.Variable;
    case "key":
      return vscode.SymbolKind.Key;
  }
}

function convertDocumentSymbol(node: DocumentSymbolNode): vscode.DocumentSymbol {
  const sym = new vscode.DocumentSymbol(node.name, node.detail, toVscodeSymbolKind(node.kind), toVscodeRange(node.range), toVscodeRange(node.selectionRange));
  sym.children = node.children.map(convertDocumentSymbol);
  return sym;
}

/** casl2x 言語向けの全プロバイダを登録し、Disposable 配列を返す。 */
export function registerLanguageProviders(service: DiagnosticService): vscode.Disposable[] {
  const selector: vscode.DocumentSelector = { language: "casl2x" };

  const hoverProvider = vscode.languages.registerHoverProvider(selector, {
    provideHover(document, position) {
      const ctx = service.getSnapshotContext(document);
      if (!ctx) return undefined;
      const result = getHover(ctx.snapshot, ctx.fileKey, {
        line: position.line,
        character: position.character,
      });
      if (!result) return undefined;
      const md = new vscode.MarkdownString(result.markdown);
      return result.range ? new vscode.Hover(md, toVscodeRange(result.range)) : new vscode.Hover(md);
    },
  });

  const completionProvider = vscode.languages.registerCompletionItemProvider(
    selector,
    {
      provideCompletionItems(document, position) {
        const ctx = service.getSnapshotContext(document);
        if (!ctx) return undefined;
        const candidates = getCompletions(ctx.snapshot, ctx.fileKey, {
          line: position.line,
          character: position.character,
        });
        return candidates.map((c) => {
          const item = new vscode.CompletionItem(c.label, toVscodeCompletionKind(c.kind));
          if (c.detail) item.detail = c.detail;
          if (c.documentation) item.documentation = new vscode.MarkdownString(c.documentation);
          if (c.sortText) item.sortText = c.sortText;
          if (c.replaceRange) item.range = toVscodeRange(c.replaceRange);
          return item;
        });
      },
    },
    ",",
    "&",
  );

  const definitionProvider = vscode.languages.registerDefinitionProvider(selector, {
    provideDefinition(document, position) {
      const ctx = service.getSnapshotContext(document);
      if (!ctx) return undefined;
      const loc = getDefinition(ctx.snapshot, ctx.fileKey, {
        line: position.line,
        character: position.character,
      });
      if (!loc) return undefined;
      return new vscode.Location(ctx.resolveUri(loc.file), toVscodeRange(loc.range));
    },
  });

  const referenceProvider = vscode.languages.registerReferenceProvider(selector, {
    provideReferences(document, position, context) {
      const ctx = service.getSnapshotContext(document);
      if (!ctx) return undefined;
      const locs = getReferences(ctx.snapshot, ctx.fileKey, { line: position.line, character: position.character }, context.includeDeclaration);
      return locs.map((loc) => new vscode.Location(ctx.resolveUri(loc.file), toVscodeRange(loc.range)));
    },
  });

  const documentSymbolProvider = vscode.languages.registerDocumentSymbolProvider(selector, {
    provideDocumentSymbols(document) {
      const ctx = service.getSnapshotContext(document);
      if (!ctx) return undefined;
      const nodes = getDocumentSymbols(ctx.snapshot, ctx.fileKey);
      return nodes.map(convertDocumentSymbol);
    },
  });

  const foldingRangeProvider = vscode.languages.registerFoldingRangeProvider(selector, {
    provideFoldingRanges(document) {
      const ctx = service.getSnapshotContext(document);
      if (!ctx) return undefined;
      const spans = getFoldingRanges(ctx.snapshot, ctx.fileKey);
      return spans.map((s) => new vscode.FoldingRange(s.startLine, s.endLine));
    },
  });

  return [hoverProvider, completionProvider, definitionProvider, referenceProvider, documentSymbolProvider, foldingRangeProvider];
}
