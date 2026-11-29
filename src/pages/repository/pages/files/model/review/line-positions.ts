import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import type { GitLabDiffLinePoint } from '@/shared/lib/gitlab/diff/line-code';

type Side = GitLabDiffLinePoint['type'];

const hunkHeader = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

type Offset = { end: number; delta: number };

const indexPatch = (
  hunks: ReturnType<typeof parseUnifiedDiff>['hunks'],
  side: Side,
) => {
  const lines = new Map<number, GitLabDiffLinePoint>();
  const offsets: Offset[] = [];
  let previousEnd = 0;
  for (const hunk of hunks) {
    const match = hunkHeader.exec(hunk.header);
    if (!match) return;
    const oldCount = Number(match[2] ?? 1);
    const newCount = Number(match[4] ?? 1);
    const oldBefore = Number(match[1]) - Number(oldCount !== 0);
    const newBefore = Number(match[3]) - Number(newCount !== 0);
    const before = side === 'new' ? newBefore : oldBefore;
    const end = before + (side === 'new' ? newCount : oldCount);
    // Refuse to infer positions from truncated or inconsistent patches.
    if (
      before < previousEnd ||
      oldBefore - newBefore !== (offsets.at(-1)?.delta ?? 0)
    )
      return;
    let oldSeen = 0;
    let newSeen = 0;
    for (const line of hunk.lines) {
      if (line.oldLine !== null) oldSeen++;
      if (line.newLine !== null) newSeen++;
      const number = side === 'new' ? line.newLine : line.oldLine;
      if (number !== null)
        lines.set(number, {
          oldLine: line.oldLine,
          newLine: line.newLine,
          type: side,
        });
    }
    if (oldSeen !== oldCount || newSeen !== newCount) return;
    offsets.push({ end, delta: oldBefore + oldCount - newBefore - newCount });
    previousEnd = end;
  }

  return { lines, offsets };
};

const findOffset = (offsets: Offset[], line: number) => {
  let low = 0;
  let high = offsets.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (offsets[mid].end < line) low = mid + 1;
    else high = mid;
  }
  return offsets[low - 1]?.delta ?? 0;
};

export const sourceLinePositions = (
  change: GitLabMergeRequestChangeDC,
  side: Side,
): ((line: number) => GitLabDiffLinePoint | undefined) | undefined => {
  const point = (oldLine: number | null, newLine: number | null) => ({
    oldLine,
    newLine,
    type: side,
  });
  if (change.new_file && side === 'new') return (line) => point(null, line);
  if (change.deleted_file && side === 'old') return (line) => point(line, null);
  if (!change.diff || change.too_large) return;
  const parsed = parseUnifiedDiff(change.diff);
  const { hunks, additions, deletions } = parsed;
  if (
    !hunks.length ||
    additions < (change.added_lines ?? 0) ||
    deletions < (change.removed_lines ?? 0)
  )
    return;

  const index = indexPatch(hunks, side);
  if (!index) return;
  const { lines, offsets } = index;
  return (line) => {
    const known = lines.get(line);
    if (known) return known;
    // In between hunks both sides have the same text, shifted by prior edits.
    const delta = findOffset(offsets, line);
    return side === 'new'
      ? point(line + delta, line)
      : point(line, line - delta);
  };
};

export const matchMrFileSide = (
  changes: GitLabMergeRequestChangeDC[],
  path: string,
  ref: string,
  refs: { base_sha?: string; head_sha?: string },
) => {
  if (ref === refs.head_sha) {
    const change = changes.find(
      (file) => !file.deleted_file && file.new_path === path,
    );
    if (change) return { change, side: 'new' as const };
  }
  if (ref === refs.base_sha) {
    const change = changes.find(
      (file) => !file.new_file && file.old_path === path,
    );
    if (change) return { change, side: 'old' as const };
  }
};
