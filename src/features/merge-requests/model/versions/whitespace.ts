import { diffArrays } from 'diff';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab/data-contracts';

const normalized = (line: string) => line.slice(1).replace(/[ \t\r\v\f]+/g, '');

// Re-pair only adjacent changed lines in a hunk. Each match consumes exactly
// one old line and one new line, preserving both sets of file coordinates.
function compareBlock(before: string[], after: string[]) {
  if (!before.length || !after.length) return;
  const changes = diffArrays(before.map(normalized), after.map(normalized), {
    maxEditLength: 128,
  });
  if (!changes?.some((part) => !part.added && !part.removed)) return;
  let oldIndex = 0;
  let newIndex = 0;
  const lines: string[] = [];
  for (const part of changes) {
    for (let index = 0; index < part.count; index++) {
      if (part.added) lines.push(after[newIndex++]);
      else if (part.removed) lines.push(before[oldIndex++]);
      else {
        oldIndex++;
        lines.push(` ${after[newIndex++].slice(1)}`);
      }
    }
  }
  return lines;
}

// A truncated block can look whitespace-only if the final lines are missing.
// Never hide a hunk whose coordinates or body cannot be verified.
function completeHunk(lines: string[]) {
  const match = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(lines[0]);
  if (!match) return false;
  let oldLines = 0;
  let newLines = 0;
  let changed = false;
  for (let i = 1; i < lines.length; i++) {
    const prefix = lines[i][0];
    if (prefix === '\\' || (i === lines.length - 1 && !prefix)) continue;
    if (prefix !== ' ' && prefix !== '+' && prefix !== '-') return false;
    if (prefix !== ' ') changed = true;
    if (prefix !== '+') oldLines++;
    if (prefix !== '-') newLines++;
  }
  return (
    changed &&
    oldLines === Number(match[1] ?? 1) &&
    newLines === Number(match[2] ?? 1)
  );
}

function filterHunk(hunk: string) {
  const lines = hunk.split('\n');
  if (!completeHunk(lines)) return hunk;
  const visible = [lines[0]];
  for (let index = 1; index < lines.length; ) {
    if (!lines[index].startsWith('-')) {
      visible.push(lines[index++]);
      continue;
    }
    const start = index;
    while (lines[index]?.startsWith('-')) index++;
    const middle = index;
    while (lines[index]?.startsWith('+')) index++;
    // Keep end-of-file changes with their original no-newline markers.
    const replacement = lines[index]?.startsWith('\\')
      ? undefined
      : compareBlock(lines.slice(start, middle), lines.slice(middle, index));
    for (const line of replacement ?? lines.slice(start, index))
      visible.push(line);
  }
  return visible.some((line) => /^[-+]/.test(line)) ? visible.join('\n') : '';
}

function filterChange(
  file: GitLabMergeRequestChangeDC,
): GitLabMergeRequestChangeDC[] {
  if (!file.diff || file.too_large || file.collapsed) return [file];
  const hunks = file.diff.split(/^(?=@@ )/m);
  const prefix = hunks[0].startsWith('@@ ') ? '' : (hunks.shift() ?? '');
  if (!hunks.length) return [file];
  const patch = hunks.map(filterHunk).join('');
  if (
    !patch &&
    !file.new_file &&
    !file.deleted_file &&
    !file.renamed_file &&
    file.old_path === file.new_path &&
    file.a_mode === file.b_mode
  )
    return [];
  const diff = prefix + patch;
  if (diff === file.diff) return [file];
  return [{ ...file, diff, added_lines: undefined, removed_lines: undefined }];
}

export function withoutWhitespaceChanges(
  changes: readonly GitLabMergeRequestChangeDC[],
) {
  return changes.flatMap(filterChange);
}
