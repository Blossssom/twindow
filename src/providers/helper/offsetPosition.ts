import * as vscode from "vscode";

export function offsetToPosition(
  source: string,
  offset: number,
): vscode.Position {
  const lines = source.slice(0, offset).split("\n");
  const line = lines.length - 1;
  const character = lines[lines.length - 1].length;
  return new vscode.Position(line, character);
}
