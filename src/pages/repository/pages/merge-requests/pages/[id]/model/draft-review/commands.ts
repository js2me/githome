import type { DraftChange } from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';

// GitLab handles quick actions on the server. Report candidate names only,
// without repeating private arguments or attempting to interpret Markdown.
export function reviewCommands(change: DraftChange | { type: 'discard' }) {
  if (change.type !== 'publish' && change.type !== 'publishAll') return [];
  const texts =
    change.type === 'publishAll'
      ? [...change.originals.map((item) => item.note), change.summary]
      : [change.original.note];
  const commands = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(/^ {0,3}(\/[a-z][a-z0-9_-]*)(?=\s|$)/gim))
      commands.add(match[1]);
  }
  return Array.from(commands);
}
