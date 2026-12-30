import { diffArrays } from 'diff';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

// Textareas expose LF regardless of the source. Match unchanged lines before
// restoring separators so that an insertion cannot shift every subsequent EOL.
export function restoreEndings(source: string, content: string) {
  const edited = content.replaceAll(/\r\n?/g, '\n');
  if (!source.includes('\r')) return edited;
  const endings = source.match(/\r\n?|\n/g) ?? [];
  const first = endings[0] ?? '\n';
  if (endings.every((ending) => ending === first))
    return edited.replaceAll('\n', first);
  const lines = edited.split('\n');
  const changes = diffArrays(source.split(/\r\n?|\n/g), lines, {
    timeout: 200,
  });
  if (!changes) throw new LocalizedError('files.mixedEndings');
  let previous = 0;
  let next = 0;
  let removed = 0;
  for (const change of changes) {
    if (change.removed) {
      removed = change.count;
      previous += removed;
      continue;
    }
    for (let i = 0; i < change.count; i++, next++) {
      if (next === lines.length - 1) break;
      const index = change.added
        ? previous - Math.max(1, removed - i)
        : previous + i;
      lines[next] += endings[Math.max(0, index)] ?? endings.at(-1) ?? first;
    }
    removed = 0;
    if (!change.added) previous += change.count;
  }
  return lines.join('');
}
