import * as vscode from "vscode";
import { extractClassEntries } from "../analyzer/classExtractor";
import { ClassOccurrence } from "../analyzer/duplicateDetector";
import { offsetToPosition } from "../providers/helper/offsetPosition";

export interface ScanResult {
  occurrences: ClassOccurrence[];
  scannedFileCount: number;
  durationMs: number;
}

export async function scanProject(
  includePatterns: string[],
  excludePatterns: string[],
  progress?: vscode.Progress<{ message?: string; increment?: number }>,
): Promise<ScanResult> {
  const start = Date.now();
  const allOccurrences: ClassOccurrence[] = [];
  const fileUris: vscode.Uri[] = [];

  for (const include of includePatterns) {
    const excludeGlob = `{${excludePatterns.join(",")}}`;
    const found = await vscode.workspace.findFiles(include, excludeGlob);

    for (const uri of found) {
      if (!fileUris.some((u) => u.fsPath === uri.fsPath)) {
        fileUris.push(uri);
      }
    }
  }

  const total = fileUris.length;

  for (let i = 0; i < fileUris.length; i++) {
    const uri = fileUris[i];

    if (progress) {
      progress.report({
        message: `${i + 1}/${total} ${vscode.workspace.asRelativePath(uri)}`,
        increment: (1 / total) * 100,
      });
    }

    const fileOccurrences = await scanFile(uri);
    allOccurrences.push(...fileOccurrences);
  }

  return {
    occurrences: allOccurrences,
    scannedFileCount: total,
    durationMs: Date.now() - start,
  };
}

export async function scanFile(uri: vscode.Uri): Promise<ClassOccurrence[]> {
  let source: string;

  try {
    const bytes = await vscode.workspace.fs.readFile(uri);
    source = Buffer.from(bytes).toString("utf-8");
  } catch {
    return [];
  }

  const entries = extractClassEntries(source);
  const occurrences: ClassOccurrence[] = [];

  for (const entry of entries) {
    const startPos = offsetToPosition(source, entry.startOffset);
    const endPos = offsetToPosition(source, entry.endOffset);
    const range = new vscode.Range(startPos, endPos);

    occurrences.push({ fileUri: uri, range, raw: entry.raw });
  }

  return occurrences;
}
