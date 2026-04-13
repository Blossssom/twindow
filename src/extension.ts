import * as vscode from "vscode";
import { DetectionMode } from "./analyzer/normalizer";
import { ApplyExtractProvider } from "./providers/codeActionProvider";
import { DuplicateTreeProvider } from "./providers/treeViewProvider";
import { scanProject, scanFile } from "./utils/fileScanner";
import {
  detectDuplicates,
  ClassOccurrence,
  DetectorConfig,
} from "./analyzer/duplicateDetector";

let projectOccurrences: ClassOccurrence[] = [];

export function activate(context: vscode.ExtensionContext) {
  // tree view 등록
  const treeProvider = new DuplicateTreeProvider();
  const treeView = vscode.window.createTreeView("twindowDuplicates", {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });
  context.subscriptions.push(treeView);

  // 프로젝트 전체 스캔
  context.subscriptions.push(
    vscode.commands.registerCommand("twindow.scanProject", async () => {
      const config = getConfig();

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Twindow: Scanning ...",
          cancellable: false,
        },
        async (progress) => {
          treeProvider.setMessage("Scanning ...");

          const result = await scanProject(
            config.includePatterns,
            config.excludePatterns,
            progress,
          );

          projectOccurrences = result.occurrences;
          refreshView(treeProvider, config);

          vscode.window.showInformationMessage(
            `Twindow: Scan ${result.scannedFileCount} files complete (${result.durationMs}ms)`,
          );
        },
      );
    }),
  );

  // 결과 초기화
  context.subscriptions.push(
    vscode.commands.registerCommand("twindow.clearResults", () => {
      projectOccurrences = [];
      treeProvider.clear();
    }),
  );

  // 클릭 시 에디터 이동
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "twindow.goToOccurrence",
      async (occurrence: ClassOccurrence) => {
        const doc = await vscode.workspace.openTextDocument(occurrence.fileUri);
        const editor = await vscode.window.showTextDocument(doc);
        editor.revealRange(
          occurrence.range,
          vscode.TextEditorRevealType.InCenter,
        );
        editor.selection = new vscode.Selection(
          occurrence.range.start,
          occurrence.range.end,
        );
      },
    ),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand(
      "twindow.setFilter",
      (filterType: "minOccurrenceCount" | "minClassCount", value: number) => {
        const config = vscode.workspace.getConfiguration("twindow");
        config.update(filterType, value, vscode.ConfigurationTarget.Workspace);
        treeProvider.setCurrentOccurrenceCount(value);
        refreshView(treeProvider, getConfig());
      },
    ),
  );

  // 파일 저장 시 자동 재스캔
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      const config = getConfig();

      if (!config.autoScanOnSave) {
        return;
      }

      if (!isSupportedFile(doc.uri)) {
        return;
      }

      projectOccurrences = projectOccurrences.filter(
        (o) => o.fileUri.fsPath !== doc.uri.fsPath,
      );

      const fresh = await scanFile(doc.uri);
      projectOccurrences.push(...fresh);

      refreshView(treeProvider, config);
    }),
  );

  // 설정 변경 시 뷰 갱신
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("twindow")) {
        if (projectOccurrences.length > 0) {
          refreshView(treeProvider, getConfig());
        }
      }
    }),
  );

  context.subscriptions.push(
    vscode.workspace.onDidCreateFiles(async (e) => {
      const config = getConfig();
      const supported = e.files.filter((uri) => isSupportedFile(uri));

      if (supported.length === 0) {
        return;
      }

      for (const uri of supported) {
        const fresh = await scanFile(uri);
        projectOccurrences.push(...fresh);
      }

      refreshView(treeProvider, config);
    }),
  );

  context.subscriptions.push(
    vscode.workspace.onDidDeleteFiles((e) => {
      const config = getConfig();
      const deletedPaths = e.files.map((uri) => uri.fsPath);

      projectOccurrences = projectOccurrences.filter((o) => {
        return !deletedPaths.some(
          (deleted) =>
            o.fileUri.fsPath === deleted ||
            o.fileUri.fsPath.startsWith(deleted + "/"),
        );
      });

      refreshView(treeProvider, config);
    }),
  );

  context.subscriptions.push(
    vscode.workspace.onDidRenameFiles(async (e) => {
      const config = getConfig();

      for (const { oldUri, newUri } of e.files) {
        projectOccurrences = projectOccurrences.filter(
          (o) => o.fileUri.fsPath !== oldUri.fsPath,
        );

        if (isSupportedFile(newUri)) {
          const fresh = await scanFile(newUri);
          projectOccurrences.push(...fresh);
        }
      }

      refreshView(treeProvider, config);
    }),
  );

  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(
      [
        { language: "typescriptreact" },
        { language: "javascriptreact" },
        { language: "vue" },
        { language: "html" },
      ],
      new ApplyExtractProvider(),
      { providedCodeActionKinds: ApplyExtractProvider.providedCodeActionkinds },
    ),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand(
      "twindow.copyAsApply",
      async (applyText: string) => {
        await vscode.env.clipboard.writeText(applyText);
        vscode.window.showInformationMessage(
          `copied to the clipboard: ${applyText}`,
        );
      },
    ),
  );
}

export function deactivate() {}

// helper

interface ExtensionConfig extends DetectorConfig {
  includePatterns: string[];
  excludePatterns: string[];
  autoScanOnSave: boolean;
}

function getConfig(): ExtensionConfig {
  const cfg = vscode.workspace.getConfiguration("twindow");
  return {
    mode: cfg.get<DetectionMode>("detectionMode", "set"),
    partialThreshold: cfg.get<number>("partialThreshold", 0.8),
    minClassCount: cfg.get<number>("minClassCount", 2),
    minOccurrenceCount: cfg.get<number>("minOccurrenceCount", 2),
    includePatterns: cfg.get<string[]>("includePatterns", [
      "**/*.{tsx,jsx,vue,html}",
    ]),
    excludePatterns: cfg.get<string[]>("excludePatterns", [
      "**/node_modules/**",
      "**/dist/**",
    ]),
    autoScanOnSave: cfg.get<boolean>("autoScanOnSave", true),
  };
}

function refreshView(provider: DuplicateTreeProvider, config: ExtensionConfig) {
  const groups = detectDuplicates(projectOccurrences, config);

  if (groups.length === 0) {
    provider.setGroups([], "No duplicate classes");
  } else {
    const fileCount = new Set(
      groups.flatMap((g) => g.occurrences.map((o) => o.fileUri.fsPath)),
    ).size;
    provider.setGroups(
      groups,
      `${groups.length} patterns / ${fileCount} files`,
    );
  }
}

function isSupportedFile(uri: vscode.Uri): boolean {
  return /\.(tsx|jsx|vue|html|ts|js)$/.test(uri.fsPath);
}
