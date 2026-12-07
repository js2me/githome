import { createTwoFilesPatch, formatPatch } from 'diff';

const splitContentLines = (content: string) => {
  const lines = content.split('\n');

  if (content.endsWith('\n') && lines[lines.length - 1] === '') {
    lines.pop();
  }

  return lines;
};

export const buildNewFileUnifiedDiff = (
  path: string,
  content: string,
): string => {
  const lines = splitContentLines(content);
  const body = lines.map((line) => `+${line}`).join('\n');

  return [
    `diff --git a/${path} b/${path}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${path}`,
    `@@ -0,0 +1,${lines.length} @@`,
    body,
  ].join('\n');
};

export const buildDeletedFileUnifiedDiff = (
  path: string,
  content: string,
): string => {
  const lines = splitContentLines(content);
  const body = lines.map((line) => `-${line}`).join('\n');

  return [
    `diff --git a/${path} b/${path}`,
    'deleted file mode 100644',
    `--- a/${path}`,
    '+++ /dev/null',
    `@@ -1,${lines.length} +0,0 @@`,
    body,
  ].join('\n');
};

export const buildModifiedFileUnifiedDiff = (
  oldPath: string,
  newPath: string,
  oldContent: string,
  newContent: string,
): string => {
  if (
    oldContent &&
    newContent &&
    oldContent.length + newContent.length > 32_000
  ) {
    const oldLines = splitContentLines(oldContent);
    const newLines = splitContentLines(newContent);
    const oldTexts = new Set(oldLines);
    // With no common lines, the exact diff is one complete replacement.
    // Avoid the quadratic search for a match that doesn't exist.
    if (!newLines.some((line) => oldTexts.has(line))) {
      const side = (lines: string[], content: string, prefix: string) => {
        const result = lines.map((line) => prefix + line);
        if (!content.endsWith('\n'))
          result.push('\\ No newline at end of file');
        return result;
      };
      return formatPatch({
        oldFileName: oldPath,
        newFileName: newPath,
        oldHeader: undefined,
        newHeader: undefined,
        hunks: [
          {
            oldStart: 1,
            oldLines: oldLines.length,
            newStart: 1,
            newLines: newLines.length,
            lines: [
              ...side(oldLines, oldContent, '-'),
              ...side(newLines, newContent, '+'),
            ],
          },
        ],
      });
    }
  }

  return createTwoFilesPatch(oldPath, newPath, oldContent, newContent);
};
