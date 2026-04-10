import * as vscode from "vscode";
import { extractClassEntries } from "../analyzer/classExtractor";
import { tokenize } from "../analyzer/normalizer";
import { offsetToPosition } from "./helper/offsetPosition";

export class ApplyExtractProvider implements vscode.CodeActionProvider {
  static readonly providedCodeActionkinds = [vscode.CodeActionKind.QuickFix];

  provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range,
  ): vscode.CodeAction[] {
    const source = document.getText();
    const entries = extractClassEntries(source);

    const matched = entries.find((entry) => {
      const startPos = offsetToPosition(source, entry.startOffset);
      const endPos = offsetToPosition(source, entry.endOffset);
      const entryRange = new vscode.Range(startPos, endPos);
      return entryRange.intersection(range) !== undefined;
    });

    if (!matched) {
      return [];
    }

    if (tokenize(matched.raw).length < 2) {
      return [];
    }

    const applyText = `@apply ${tokenize(matched.raw).join(" ")};`;

    const action = new vscode.CodeAction(
      "Copy as @apply",
      vscode.CodeActionKind.QuickFix,
    );

    action.command = {
      command: "twindow.copyAsApply",
      title: "Copy as @apply",
      arguments: [applyText],
    };

    return [action];
  }
}
