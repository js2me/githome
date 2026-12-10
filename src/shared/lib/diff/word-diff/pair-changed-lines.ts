import { tokenizeDiffWords } from '../compute-word-diff';
import type { DiffDisplayLine } from '../parse-unified-diff';

const MAX_COMPARISONS = 4096;
const MAX_BLOCK_SIDE = 256;
const MAX_LINE_LENGTH = 1024;
const WORD = /[\p{L}\p{N}]/u;

const describeLine = (text: string) => {
  if (text.length > MAX_LINE_LENGTH) return null;
  const counts = new Map<string, number>();
  let size = 0;
  for (const word of tokenizeDiffWords(text)) {
    if (!WORD.test(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
    size += 1;
  }
  return size ? { counts, size } : null;
};

type LineWords = NonNullable<ReturnType<typeof describeLine>>;

const matchScore = (before: LineWords | null, after: LineWords | null) => {
  if (!before || !after) return 0;
  const total = before.size + after.size;
  const minimum = total <= 4 ? 50 : 55;
  const smaller = before.size <= after.size ? before : after;
  const larger = smaller === before ? after : before;
  if (200 * smaller.size < minimum * total) return 0;

  let common = 0;
  for (const [word, count] of smaller.counts) {
    common += Math.min(count, larger.counts.get(word) ?? 0);
  }
  // Shared punctuation and indentation aren't evidence of a replacement.
  const similarity = Math.floor((200 * common) / total);
  return Math.max(0, similarity - minimum + 1);
};

enum Move {
  SkipBefore,
  SkipAfter,
  Pair,
}

const matchBlock = (
  deleted: DiffDisplayLine[],
  added: DiffDisplayLine[],
  pairs: Map<DiffDisplayLine, DiffDisplayLine>,
) => {
  // Row construction runs on the UI thread. Large rewrites keep line colors only.
  if (
    !deleted.length ||
    !added.length ||
    deleted.length > MAX_BLOCK_SIDE ||
    added.length > MAX_BLOCK_SIDE ||
    deleted.length * added.length > MAX_COMPARISONS
  )
    return;

  const before = deleted.map(({ text }) => describeLine(text));
  const after = added.map(({ text }) => describeLine(text));
  const width = after.length + 1;
  const scores = new Uint16Array((before.length + 1) * width);
  const moves = new Uint8Array(scores.length);

  // Maximize similarity across the block without crossing pairs or forcing a
  // match. This lets inserted and removed lines fall between real replacements.
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      const pos = i * width + j;
      const skipBefore = scores[pos + width];
      const skipAfter = scores[pos + 1];
      const similarity = matchScore(before[i], after[j]);
      const take = similarity + scores[pos + width + 1];
      if (similarity && take >= skipBefore && take >= skipAfter) {
        scores[pos] = take;
        moves[pos] = Move.Pair;
      } else if (skipAfter > skipBefore) {
        scores[pos] = skipAfter;
        moves[pos] = Move.SkipAfter;
      } else {
        scores[pos] = skipBefore;
      }
    }
  }

  for (let i = 0, j = 0; i < before.length && j < after.length; ) {
    const move = moves[i * width + j];
    if (move === Move.Pair) {
      pairs.set(deleted[i], added[j]);
      pairs.set(added[j], deleted[i]);
    }
    if (move !== Move.SkipAfter) i += 1;
    if (move !== Move.SkipBefore) j += 1;
  }
};

export const buildWordDiffPairMap = (lines: readonly DiffDisplayLine[]) => {
  const pairs = new Map<DiffDisplayLine, DiffDisplayLine>();
  let deleted: DiffDisplayLine[] = [];
  let added: DiffDisplayLine[] = [];

  for (const line of lines) {
    if (line.type === 'delete') deleted.push(line);
    else if (line.type === 'add') added.push(line);
    else if (line.type === 'context' && (deleted.length || added.length)) {
      matchBlock(deleted, added, pairs);
      deleted = [];
      added = [];
    }
  }
  matchBlock(deleted, added, pairs);
  return pairs;
};
