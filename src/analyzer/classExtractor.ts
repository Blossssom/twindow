export interface ClassEntry {
  raw: string;
  startOffset: number;
  endOffset: number;
}

const PATTERNS: RegExp[] = [
  // className="..." className='...'
  /className\s*=\s*["']([^"']+)["']/g,

  // className={`flex items-center`}
  /className\s*=\s*\{`([^`${}]+)`\}/g,

  // class="..." (Vue / HTML)
  /(?<![a-z-])class\s*=\s*["']([^"']+)["']/g,

  // tw`flex items-center`
  /\btw`([^`${}]+)`/g,
];

// cn() / clsx()
const CN_FUNC_RE = /(?:cn|clsx|cva|cx|classNames?)\s*\(([^)]*)\)/g;
const STRING_LITERAL_RE = /["'`]([^"'`${}]+)["'`]/g;

export function extractClassEntries(source: string): ClassEntry[] {
  const entries: ClassEntry[] = [];

  // common patterns
  for (const pattern of PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(source)) !== null) {
      const fullMatch = match[0];
      const classContent = match[1];

      if (!classContent || !classContent.trim()) {
        continue;
      }

      const captureStart = match.index + fullMatch.indexOf(classContent);
      const captureEnd = captureStart + classContent.length;

      entries.push({
        raw: classContent,
        startOffset: captureStart,
        endOffset: captureEnd,
      });
    }
  }

  CN_FUNC_RE.lastIndex = 0;
  let cnMatch: RegExpExecArray | null;

  while ((cnMatch = CN_FUNC_RE.exec(source)) !== null) {
    const argsContent = cnMatch[1];
    const argsStart = cnMatch.index + cnMatch[0].indexOf(argsContent);

    STRING_LITERAL_RE.lastIndex = 0;
    let strMatch: RegExpExecArray | null;

    while ((strMatch = STRING_LITERAL_RE.exec(argsContent)) !== null) {
      const fullStr = strMatch[0];
      const classContent = strMatch[1];

      if (!classContent || !classContent.trim()) {
        continue;
      }

      const captureStart =
        argsStart + strMatch.index + fullStr.indexOf(classContent);
      const captureEnd = captureStart + classContent.length;

      entries.push({
        raw: classContent,
        startOffset: captureStart,
        endOffset: captureEnd,
      });
    }
  }

  entries.sort((a, b) => a.startOffset - b.startOffset);
  return deduplicateByOffset(entries);
}

function deduplicateByOffset(entries: ClassEntry[]): ClassEntry[] {
  const result: ClassEntry[] = [];
  let lastEnd = -1;

  for (const entry of entries) {
    if (entry.startOffset >= lastEnd) {
      result.push(entry);
      lastEnd = entry.endOffset;
    }
  }

  return result;
}
