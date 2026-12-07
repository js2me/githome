import type { GitLabDiscussionDC, GitLabNoteDC } from '@/shared/api/gitlab';

type TimelineEntry =
  | { kind: 'discussion'; id: string; discussion: GitLabDiscussionDC }
  | {
      kind: 'system-stack';
      id: string;
      notes: GitLabNoteDC[];
      routine?: true;
    };

const getSystemEvent = (discussion: GitLabDiscussionDC) => {
  const note = discussion.notes[0];
  return discussion.notes.length === 1 && note?.system ? note : undefined;
};

export const groupDiscussionEvents = (
  discussions: readonly GitLabDiscussionDC[],
  collapseRoutineEvents = false,
) => {
  const entries: TimelineEntry[] = [];
  let index = 0;
  while (index < discussions.length) {
    const discussion = discussions[index++];
    const first = getSystemEvent(discussion);
    const body = collapseRoutineEvents ? undefined : first?.body.trim();
    if (!first || (!collapseRoutineEvents && !body)) {
      entries.push({ kind: 'discussion', id: discussion.id, discussion });
      continue;
    }

    const notes = [first];
    while (index < discussions.length) {
      const next = getSystemEvent(discussions[index]);
      if (!next || (!collapseRoutineEvents && next.body.trim() !== body)) break;
      notes.push(next);
      index++;
    }
    if (collapseRoutineEvents || notes.length > 1) {
      entries.push({
        kind: 'system-stack',
        id: discussion.id,
        notes,
        ...(collapseRoutineEvents ? { routine: true } : {}),
      });
    } else {
      entries.push({ kind: 'discussion', id: discussion.id, discussion });
    }
  }
  return entries;
};
