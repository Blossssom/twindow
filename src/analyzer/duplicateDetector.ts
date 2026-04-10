import * as vscode from "vscode";
import {
  DetectionMode,
  getKey,
  jaccardSimilarity,
  tokenize,
} from "./normalizer";

export interface ClassOccurrence {
  fileUri: vscode.Uri;
  range: vscode.Range;
  raw: string;
}

export interface DuplicateGroup {
  key: string;
  mode: DetectionMode;
  similarity?: number;
  occurrences: ClassOccurrence[];
}

export interface DetectorConfig {
  mode: DetectionMode;
  partialThreshold: number;
  minClassCount: number;
  minOccurrenceCount: number;
}

export function detectDuplicates(
  occurrences: ClassOccurrence[],
  config: DetectorConfig,
): DuplicateGroup[] {
  const filtered = occurrences.filter(
    (occ) => tokenize(occ.raw).length >= config.minClassCount,
  );

  let groups: DuplicateGroup[];

  if (config.mode === "partial") {
    groups = detectPartial(filtered, config.partialThreshold);
  } else {
    groups = detectKeyBased(filtered, config.mode);
  }

  return groups.filter(
    (g) => g.occurrences.length >= config.minOccurrenceCount,
  );
}

function detectKeyBased(
  occurrences: ClassOccurrence[],
  mode: DetectionMode,
): DuplicateGroup[] {
  const map = new Map<string, ClassOccurrence[]>();

  for (const occ of occurrences) {
    const key = getKey(occ.raw, mode);
    const group = map.get(key) ?? [];
    group.push(occ);
    map.set(key, group);
  }

  const result: DuplicateGroup[] = [];

  for (const [key, group] of map.entries()) {
    if (group.length >= 2) {
      result.push({ key, mode, occurrences: group });
    }
  }

  return result.sort((a, b) => b.occurrences.length - a.occurrences.length);
}

function detectPartial(
  occurrences: ClassOccurrence[],
  threshold: number,
): DuplicateGroup[] {
  const visited = new Set<number>();
  const groups: DuplicateGroup[] = [];

  for (let i = 0; i < occurrences.length; i++) {
    if (visited.has(i)) {
      continue;
    }

    const cluster: ClassOccurrence[] = [occurrences[i]];
    let minSimilarity = 1.0;

    for (let j = i + 1; j < occurrences.length; j++) {
      if (visited.has(j)) {
        continue;
      }

      const sim = jaccardSimilarity(occurrences[i].raw, occurrences[j].raw);
      if (sim >= threshold) {
        cluster.push(occurrences[j]);
        visited.add(j);
        minSimilarity = Math.min(minSimilarity, sim);
      }
    }

    if (cluster.length >= 2) {
      visited.add(i);
      groups.push({
        key: getKey(occurrences[i].raw, "set"),
        mode: "partial",
        similarity: minSimilarity,
        occurrences: cluster,
      });
    }
  }

  return groups.sort((a, b) => b.occurrences.length - a.occurrences.length);
}
