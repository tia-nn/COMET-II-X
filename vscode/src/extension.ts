// CASL II/X VS Code 拡張機能のエントリーポイント。

import type * as vscode from "vscode";
import { DiagnosticService } from "#/vscode/diagnosticService";
import { registerLanguageProviders } from "#/vscode/providers";

let diagnosticService: DiagnosticService | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const service = new DiagnosticService();
  diagnosticService = service;
  context.subscriptions.push(service, ...registerLanguageProviders(service));
  service.initialize();
}

export function deactivate(): void {
  diagnosticService?.dispose();
  diagnosticService = undefined;
}
