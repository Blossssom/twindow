export type DetectionMode = "exact" | "set" | "partial";

export function tokenize(raw: string): string[] {
  return raw.split(/\s+/).filter(Boolean);
}

export function exactKey(raw: string): string {
  return tokenize(raw).join(" ");
}

export function setKey(raw: string): string {
  return tokenize(raw).sort().join(" ");
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(tokenize(a));
  const setB = new Set(tokenize(b));

  const intersection = new Set([...setA].filter((x) => setB.has(x)));
  const union = new Set([...setA, ...setB]);

  if (union.size === 0) {
    return 0;
  }

  return intersection.size / union.size;
}

export function getKey(raw: string, mode: DetectionMode): string {
  switch (mode) {
    case "exact":
      return exactKey(raw);
    case "set":
    case "partial":
      return setKey(raw);
  }
}
