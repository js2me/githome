import { diffArrays } from 'diff';

export interface WordDiffSegment {
  text: string;
  highlight: 'add' | 'del' | null;
}

export const tokenizeDiffWords = (text: string): string[] =>
  text.match(/[\p{L}\p{M}\p{N}\p{Pc}$]+|\s+|[^\s]/gu) ?? [];

export const computeWordDiffSegments = (
  oldText: string,
  newText: string,
  variant: 'delete' | 'add',
  timeout = 20,
): WordDiffSegment[] => {
  const oldTokens = tokenizeDiffWords(oldText);
  const newTokens = tokenizeDiffWords(newText);
  let start = 0;
  let oldEnd = oldTokens.length;
  let newEnd = newTokens.length;

  // Anchor both ends so repeated punctuation inside an insertion doesn't
  // steal an unchanged closing delimiter from the end of the line.
  while (
    start < oldEnd &&
    start < newEnd &&
    oldTokens[start] === newTokens[start]
  )
    start += 1;
  while (
    oldEnd > start &&
    newEnd > start &&
    oldTokens[oldEnd - 1] === newTokens[newEnd - 1]
  ) {
    oldEnd -= 1;
    newEnd -= 1;
  }

  const changes = diffArrays(
    oldTokens.slice(start, oldEnd),
    newTokens.slice(start, newEnd),
    { timeout },
  );
  if (!changes) return [];

  const segments: WordDiffSegment[] = [];
  const append = (text: string, highlight: WordDiffSegment['highlight']) => {
    if (!text) return;
    const previous = segments.at(-1);
    if (previous?.highlight === highlight) previous.text += text;
    else segments.push({ text, highlight });
  };

  append(oldTokens.slice(0, start).join(''), null);
  for (const change of changes) {
    if (variant === 'delete' ? change.added : change.removed) continue;
    append(
      change.value.join(''),
      change.added ? 'add' : change.removed ? 'del' : null,
    );
  }
  append(oldTokens.slice(oldEnd).join(''), null);

  return segments;
};
