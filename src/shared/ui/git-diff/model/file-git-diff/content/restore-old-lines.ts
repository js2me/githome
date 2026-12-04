import type { ParsedFileDiff } from '@/shared/lib/diff/parse-unified-diff';

// Reverse the patch over the cached new revision without fetching another file.
export const restoreOldLines = (
  parsed: ParsedFileDiff,
  newLines: readonly string[],
): string[] | undefined => {
  const oldLines: string[] = [];
  let newIndex = 0;

  for (const hunk of parsed.hunks) {
    // An empty new-side range points after the line named in the header.
    const start = hunk.newStart - (hunk.endingNewLine > hunk.newStart ? 1 : 0);
    if (start < newIndex || start > newLines.length) return;

    while (newIndex < start) oldLines.push(newLines[newIndex++]);

    for (const line of hunk.lines) {
      if (line.newLine !== null && newLines[newIndex++] !== line.text) return;
      if (line.oldLine !== null) {
        if (line.oldLine !== oldLines.length + 1) return;
        oldLines.push(line.text);
      }
    }
  }

  while (newIndex < newLines.length) oldLines.push(newLines[newIndex++]);
  return oldLines;
};
