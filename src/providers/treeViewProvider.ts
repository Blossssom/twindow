import * as vscode from "vscode";
import * as path from "path";
import { DuplicateGroup, ClassOccurrence } from "../analyzer/duplicateDetector";

export type TreeNode = FilterNode | GroupNode | OccurrenceNode | EmptyNode;

export class FilterNode extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly value: number,
    public readonly isActive: boolean,
    public readonly filterType: "minOccurrenceCount" | "minClassCount",
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);

    this.description = isActive ? "✓" : "";
    this.iconPath = new vscode.ThemeIcon(
      isActive ? "circle-filled" : "circle-outline",
      isActive ? new vscode.ThemeColor("charts.blue") : undefined,
    );

    this.command = {
      command: "twindow.setFilter",
      title: "change filter",
      arguments: [filterType, value],
    };
    this.contextValue = "filterNode";
  }
}

export class GroupNode extends vscode.TreeItem {
  constructor(
    public readonly group: DuplicateGroup,
    public readonly index: number,
  ) {
    const label = truncateKey(group.key, 50);
    super(label, vscode.TreeItemCollapsibleState.Collapsed);

    this.description = `${group.occurrences.length} place ${modeTag(group.mode, group.similarity)}`;
    this.tooltip = new vscode.MarkdownString(
      `**Duplicate Class Patterns**\n\`\`\`\n${group.key}\n\`\`\`\n\n` +
        `- Sensing mode: \`${group.mode}\`\n` +
        (group.similarity !== undefined
          ? `- similarity: \`${(group.similarity * 100).toFixed(0)}%\`\n`
          : "") +
        `- Number of appearances: ${group.occurrences.length}place`,
    );
    this.iconPath = new vscode.ThemeIcon(
      "symbol-color",
      new vscode.ThemeColor("charts.yellow"),
    );
    this.contextValue = "duplicateGroup";
  }
}

export class OccurrenceNode extends vscode.TreeItem {
  constructor(
    public readonly occurrence: ClassOccurrence,
    public readonly groupIndex: number,
  ) {
    const fileName = path.basename(occurrence.fileUri.fsPath);
    const line = occurrence.range.start.line + 1;
    super(fileName, vscode.TreeItemCollapsibleState.None);

    this.description = `:${line}`;
    this.tooltip = `${vscode.workspace.asRelativePath(occurrence.fileUri)}:${line}`;
    this.resourceUri = occurrence.fileUri;
    this.iconPath = new vscode.ThemeIcon("go-to-file");
    this.contextValue = "duplicateOccurrence";

    this.command = {
      command: "twindow.goToOccurrence",
      title: "위치로 이동",
      arguments: [occurrence],
    };
  }
}

export class EmptyNode extends vscode.TreeItem {
  constructor(message: string) {
    super(message, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon("check");
    this.contextValue = "emptyNode";
  }
}

export class DuplicateTreeProvider implements vscode.TreeDataProvider<TreeNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<
    TreeNode | undefined
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private groups: DuplicateGroup[] = [];
  private statusMessage = "Press the 🔍 button to scan";
  private currentOccurrenceCount: number = 2;

  setGroups(groups: DuplicateGroup[], message?: string) {
    this.groups = groups;
    if (message) {
      this.statusMessage = message;
    }
    this._onDidChangeTreeData.fire(undefined);
  }

  setMessage(message: string) {
    this.statusMessage = message;
    this.groups = [];
    this._onDidChangeTreeData.fire(undefined);
  }

  setCurrentOccurrenceCount(value: number) {
    this.currentOccurrenceCount = value;
    this._onDidChangeTreeData.fire(undefined);
  }

  clear() {
    this.setMessage("Press the 🔍 button to scan");
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: TreeNode): TreeNode[] {
    if (!element) {
      const filterNodes = [
        new FilterNode(
          "more than 2",
          2,
          this.currentOccurrenceCount === 2,
          "minOccurrenceCount",
        ),
        new FilterNode(
          "more than 3",
          3,
          this.currentOccurrenceCount === 3,
          "minOccurrenceCount",
        ),
        new FilterNode(
          "more than 5",
          5,
          this.currentOccurrenceCount === 5,
          "minOccurrenceCount",
        ),
      ];

      if (this.groups.length === 0) {
        return [...filterNodes, new EmptyNode(this.statusMessage)];
      }
      return [
        ...filterNodes,
        ...this.groups.map((g, i) => new GroupNode(g, i)),
      ];
    }

    if (element instanceof GroupNode) {
      return element.group.occurrences.map(
        (occ) => new OccurrenceNode(occ, element.index),
      );
    }

    return [];
  }
}

function modeTag(mode: string, similarity?: number): string {
  switch (mode) {
    case "exact":
      return "[exact]";
    case "set":
      return "[set]";
    case "partial":
      return `[partial ${similarity !== undefined ? (similarity * 100).toFixed(0) + "%" : ""}]`;
    default:
      return "";
  }
}

function truncateKey(key: string, maxLen: number): string {
  if (key.length <= maxLen) {
    return key;
  }

  return key.slice(0, maxLen - 1) + "…";
}
