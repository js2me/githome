import type { WordDiffSegment } from '../compute-word-diff';

import { computeVSCodeDiff } from './vscode';

export const computeVSCodeInlineSegments = (
  oldText: string,
  newText: string,
  variant: 'delete' | 'add',
  budget = 20,
): WordDiffSegment[] => {
  const diff = computeVSCodeDiff([oldText], [newText], budget);
  if (diff.hitTimeout) return [];

  const text = variant === 'delete' ? oldText : newText;
  const highlight = variant === 'delete' ? 'del' : 'add';
  const segments: WordDiffSegment[] = [];
  let offset = 0;
  for (const change of diff.changes) {
    for (const inner of change.innerChanges ?? []) {
      const range =
        variant === 'delete' ? inner.originalRange : inner.modifiedRange;
      const start = range.startColumn - 1;
      const end = range.endColumn - 1;
      if (start === end) continue;
      if (start > offset)
        segments.push({ text: text.slice(offset, start), highlight: null });
      segments.push({ text: text.slice(start, end), highlight });
      offset = end;
    }
  }
  if (offset < text.length)
    segments.push({ text: text.slice(offset), highlight: null });
  return segments;
};
