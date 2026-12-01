import type { GitLabDiscussionDC, GitLabNoteDC } from '@/shared/api/gitlab';

type TimelineEntry =
  | { kind: 'discussion'; id: string; discussion: GitLabDiscussionDC }
  | { kind: 'system-stack'; id: string; notes: GitLabNoteDC[] };

const getSystemEvent = (discussion: GitLabDiscussionDC) => {
  const note = discussion.notes[0];
  return discussion.notes.length === 1 && note?.system ? note : undefined;
};

export const groupDiscussionEvents = (
  discussions: readonly GitLabDiscussionDC[],
) => {
  const entries: TimelineEntry[] = [];
  let index = 0;
  while (index < discussions.length) {
    const discussion = discussions[index++];
    const first = getSystemEvent(discussion);
    const body = first?.body.trim();
    if (first && body) {
      let notes: GitLabNoteDC[] | undefined;
      while (index < discussions.length) {
        const next = getSystemEvent(discussions[index]);
        if (!next || next.body.trim() !== body) break;
        notes ??= [first];
        notes.push(next);
        index++;
      }
      if (notes) {
        entries.push({ kind: 'system-stack', id: discussion.id, notes });
        continue;
      }
    }
    entries.push({ kind: 'discussion', id: discussion.id, discussion });
  }
  return entries;
};
