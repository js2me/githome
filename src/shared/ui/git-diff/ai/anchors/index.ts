import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  type DiffDisplayLine,
  parseUnifiedDiff,
} from '@/shared/lib/diff/parse-unified-diff';
import { getLineKeyFromDiffLine } from '@/shared/lib/gitlab/discussions/diff-discussions';
import type { AiAnchor } from '../model/context';

interface AiAnchorSnapshot {
  oldPath: string;
  newPath: string;
  anchor?: AiAnchor;
}

interface LocatedAiThread {
  change: ReviewFileChange;
  anchor?: AiAnchor;
  relocated: boolean;
}

type DiffPrefix = '+' | '-' | ' ';

interface SavedLine {
  prefix: DiffPrefix;
  side: '+' | '−';
  number: number;
  text: string;
}

function savedLines(anchor: AiAnchor): SavedLine[] | undefined {
  const result: SavedLine[] = [];
  for (const line of anchor.snippet.split('\n')) {
    // A range that crosses hunks may cross an undisplayed gap. Do not infer
    // that its pieces are adjacent in a subsequent version.
    const match = /^([+−])(\d+) ([ +-])([^\r]*)\r?$/u.exec(line);
    if (!match) return undefined;
    result.push({
      side: match[1] as SavedLine['side'],
      number: Number(match[2]),
      prefix: match[3] as DiffPrefix,
      text: match[4],
    });
  }
  // A lone delimiter or an empty line is not a useful identity.
  return result.some(({ text }) => /[\p{L}\p{N}_$]/u.test(text))
    ? result
    : undefined;
}

const prefixOf = (line: DiffDisplayLine): DiffPrefix =>
  line.type === 'add' ? '+' : line.type === 'delete' ? '-' : ' ';

const labelOf = (line: DiffDisplayLine) =>
  line.newLine !== null ? `+${line.newLine}` : `−${line.oldLine}`;

const normalizeLineEnd = (text: string) => text.replace(/\r$/, '');

const diffCache = new WeakMap<
  ReviewFileChange,
  { patch: string; hunks: DiffDisplayLine[][] }
>();

function getHunks(change: ReviewFileChange) {
  const patch = change.diff || '';
  const cached = diffCache.get(change);
  if (cached?.patch === patch) return cached.hunks;
  const hunks = parseUnifiedDiff(patch).hunks.map(({ lines }) =>
    lines.filter(({ type }) => type !== 'no-newline'),
  );
  diffCache.set(change, { patch, hunks });
  return hunks;
}

function getAnchor(
  change: ReviewFileChange,
  lines: DiffDisplayLine[],
): AiAnchor | undefined {
  const startLine = lines[0];
  const endLine = lines.at(-1);
  if (!startLine || !endLine) return undefined;
  const startKey = getLineKeyFromDiffLine(
    change.old_path,
    change.new_path,
    startLine,
  );
  const endKey = getLineKeyFromDiffLine(
    change.old_path,
    change.new_path,
    endLine,
  );
  if (!startKey || !endKey) return undefined;
  return {
    startKey,
    endKey,
    start: labelOf(startLine),
    end: labelOf(endLine),
    snippet: lines
      .map((line) => `${labelOf(line)} ${prefixOf(line)}${line.text}`)
      .join('\n'),
  };
}

function candidateChange(change: ReviewFileChange, snapshot: AiAnchorSnapshot) {
  return (
    change.new_path === snapshot.newPath ||
    ((change.renamed_file || change.deleted_file) &&
      change.old_path === snapshot.newPath)
  );
}

export function locateAiThread(
  snapshot: AiAnchorSnapshot,
  changes: readonly ReviewFileChange[],
  sameRevision: boolean,
): LocatedAiThread | undefined {
  if (sameRevision) {
    const change = changes.find(
      ({ old_path, new_path }) =>
        old_path === snapshot.oldPath && new_path === snapshot.newPath,
    );
    // Same revision and exact path pair keep the original row coordinates
    // intact, including anchors in expanded context not present in the patch.
    return change && { change, anchor: snapshot.anchor, relocated: false };
  }

  const candidates = changes.filter((change) =>
    candidateChange(change, snapshot),
  );
  if (!snapshot.anchor) {
    if (candidates.length !== 1 || candidates[0].deleted_file) return undefined;
    const change = candidates[0];
    return { change, relocated: change.new_path !== snapshot.newPath };
  }

  const selected = savedLines(snapshot.anchor);
  if (!selected) return undefined;
  let match: LocatedAiThread | undefined;
  for (const change of candidates) {
    // Uniqueness cannot be established from a truncated patch, including when
    // another candidate also appears to match.
    if (change.collapsed || change.too_large || !change.diff) return undefined;
    for (const hunk of getHunks(change)) {
      for (let i = 0; i + selected.length <= hunk.length; i += 1) {
        if (
          !selected.every(({ prefix, side, text }, offset) => {
            const line = hunk[i + offset];
            return (
              prefixOf(line) === prefix &&
              (line.newLine !== null ? '+' : '−') === side &&
              normalizeLineEnd(line.text) === text
            );
          })
        ) {
          continue;
        }
        if (match) return undefined;
        const anchor = getAnchor(change, hunk.slice(i, i + selected.length));
        if (anchor) {
          match = {
            change,
            anchor,
            relocated:
              anchor.startKey !== snapshot.anchor.startKey ||
              anchor.endKey !== snapshot.anchor.endKey,
          };
        }
      }
    }
  }
  return match;
}

export type AiAnchorInFile = 'present' | 'absent' | 'unknown';

/**
 * Check whether the exact selected new-side text still occurs in the latest
 * file. An absent match is not proof that it was removed from the repository.
 */
export function checkAiAnchorInFile(
  anchor: AiAnchor | undefined,
  content: string | null | undefined,
): AiAnchorInFile {
  if (!anchor || content == null || content.includes('\0')) return 'unknown';
  const lines = savedLines(anchor)?.filter(({ side }) => side === '+');
  if (
    !lines?.length ||
    !lines.some(({ text }) => /[\p{L}\p{N}_$]/u.test(text)) ||
    lines.some(
      ({ number }, index) =>
        index > 0 && number !== lines[index - 1].number + 1,
    )
  ) {
    return 'unknown';
  }
  const fileLines = content.split('\n').map(normalizeLineEnd);
  let found = false;
  for (let i = 0; i + lines.length <= fileLines.length; i += 1) {
    if (lines.every(({ text }, offset) => fileLines[i + offset] === text)) {
      if (found) return 'unknown';
      found = true;
    }
  }
  return found ? 'present' : 'absent';
}
