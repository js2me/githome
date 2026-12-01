import type {
  GitLabMergeRequestChangeDC,
  GitLabNotePositionDC,
  GitLabNotePositionLinePointDC,
} from '@/shared/api/gitlab';
import {
  type DiffDisplayLine,
  parseUnifiedDiff,
} from '@/shared/lib/diff/parse-unified-diff';

export interface DiscussionDiffLine extends DiffDisplayLine {
  selected: boolean;
  gapBefore?: boolean;
}

type LinePoint = {
  old: number | null;
  new: number | null;
};

const CONTEXT = 3;
const MAX_LINES = 24;
const FILE_PREVIEW_LINES = 10;
const MAX_FILE_CONTENT = 2 * 1024 * 1024;

const lineNumber = (value: number | string | null | undefined) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
};

const toPoint = (
  point: GitLabNotePositionLinePointDC | null | undefined,
): LinePoint | null => {
  const old = lineNumber(point?.old_line);
  const next = lineNumber(point?.new_line);
  if (old !== null || next !== null) return { old, new: next };

  // Legacy line codes include the current counter on both sides, even when an
  // insertion/deletion has no actual line on the opposite side.
  const encoded = point?.line_code?.match(/_(\d*)_(\d*)$/);
  const encodedOld = point?.type === 'new' ? null : lineNumber(encoded?.[1]);
  const encodedNew = point?.type === 'old' ? null : lineNumber(encoded?.[2]);
  return encodedOld !== null || encodedNew !== null
    ? { old: encodedOld, new: encodedNew }
    : null;
};

const getRange = (position: GitLabNotePositionDC) => {
  const start = toPoint(position.line_range?.start);
  const end = toPoint(position.line_range?.end);
  const anchor = toPoint(position);
  const from = start ?? anchor ?? end;
  const to = end ?? anchor ?? start;
  return from && to ? { from, to } : null;
};

const indexPatch = (patch: string) => {
  const oldRows = new Map<number, number>();
  const newRows = new Map<number, number>();
  const rows: {
    line: DiffDisplayLine;
    hunk: { start: number; end: number };
  }[] = [];
  for (const { lines } of parseUnifiedDiff(patch).hunks) {
    const hunk = { start: rows.length, end: rows.length + lines.length };
    for (const line of lines) {
      if (line.oldLine !== null) oldRows.set(line.oldLine, rows.length);
      if (line.newLine !== null) newRows.set(line.newLine, rows.length);
      rows.push({ line, hunk });
    }
  }
  const find = ({ old, new: next }: LinePoint) => {
    if (old === null) return next === null ? undefined : newRows.get(next);
    const row = oldRows.get(old);
    if (next === null || row === newRows.get(next)) return row;
    return undefined;
  };
  return { rows, find };
};

const patchIndexes = new WeakMap<
  GitLabMergeRequestChangeDC,
  { patch: string; index: ReturnType<typeof indexPatch> }
>();

const getPatchIndex = (change: GitLabMergeRequestChangeDC) => {
  const patch = change.diff;
  const cached = patchIndexes.get(change);
  if (cached?.patch === patch) return cached.index;
  const index = indexPatch(patch);
  patchIndexes.set(change, { patch, index });
  return index;
};

export const getDiscussionDiffExcerpt = (
  position: GitLabNotePositionDC,
  change: GitLabMergeRequestChangeDC | undefined,
): DiscussionDiffLine[] => {
  if (!change?.diff || position.position_type === 'image') return [];

  const { rows, find } = getPatchIndex(change);
  const range = getRange(position);
  if (!range) {
    return rows
      .slice(0, Math.min(rows[0]?.hunk.end ?? 0, FILE_PREVIEW_LINES))
      .map(({ line }) => ({ ...line, selected: false }));
  }

  const from = find(range.from);
  const to = find(range.to);
  // Don't preview unrelated lines when the exact anchor is not in the patch.
  if (from === undefined || to === undefined) return [];

  const start = Math.min(from, to);
  const end = Math.max(from, to);
  const first = Math.max(rows[start].hunk.start, start - CONTEXT);
  const last = Math.min(rows[end].hunk.end, end + CONTEXT + 1);
  return rows
    .slice(first, Math.min(last, first + MAX_LINES))
    .map(({ line, hunk }, index) => ({
      ...line,
      selected: first + index >= start && first + index <= end,
      gapBefore: index > 0 && first + index === hunk.start,
    }));
};

export const getDiscussionRawAnchor = (position: GitLabNotePositionDC) => {
  if (position.position_type === 'image') return null;
  const range = getRange(position);
  if (!range) return null;
  const anchor = toPoint(position);
  // Prefer the new side for unchanged lines; removals are only on the old side.
  const from = range.from;
  const to = range.to;
  const side =
    from.new !== null && to.new !== null
      ? 'new'
      : from.old !== null && to.old !== null
        ? 'old'
        : (anchor ?? to).new !== null
          ? 'new'
          : 'old';
  const start = from[side] ?? anchor?.[side] ?? to[side];
  const end = to[side] ?? anchor?.[side] ?? from[side];
  if (start === null || end === null) return null;
  return {
    side,
    start: Math.min(start, end),
    end: Math.max(start, end),
    from,
    to,
  } as const;
};

export const splitDiscussionFileContent = (content: string) => {
  if (content.length > MAX_FILE_CONTENT || content.includes('\0')) return [];
  const lines = content.split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
};

export const getDiscussionRawExcerpt = (
  anchor: NonNullable<ReturnType<typeof getDiscussionRawAnchor>>,
  fileLines: readonly string[],
): DiscussionDiffLine[] => {
  const { side, start, end, from, to } = anchor;
  if (end > fileLines.length) return [];

  const first = Math.max(start - CONTEXT - 1, 0);
  const last = Math.min(end + CONTEXT, first + MAX_LINES, fileLines.length);
  const other = side === 'old' ? 'new' : 'old';
  return fileLines.slice(first, last).map((text, index) => {
    const number = first + index + 1;
    const point =
      number === from[side] ? from : number === to[side] ? to : null;
    const oppositeNumber = point?.[other] ?? null;
    const type =
      start === end && number === start && point && oppositeNumber === null
        ? side === 'old'
          ? 'delete'
          : 'add'
        : 'context';
    return {
      type,
      text,
      oldLine: side === 'old' ? number : oppositeNumber,
      newLine: side === 'new' ? number : oppositeNumber,
      selected: number >= start && number <= end,
    };
  });
};
