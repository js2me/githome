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

// Match the opening line of GitLab's system notes, without comparing diffs,
// commit messages or the contents of the old and new title.
const isRoutineEvent = (body: string) =>
  /^added [1-9]\d* commits?(?=\s|$)/.test(body) ||
  body === 'changed the description' ||
  body === 'resolved all threads' ||
  /^(?:assigned to|requested review from)\s+\S/.test(body) ||
  body === 'approved this merge request' ||
  /^reset approvals from .+ by pushing to the branch$/.test(body) ||
  // GitLab wraps title diffs in a raw HTML paragraph.
  /^(?:<p>\s*)?changed title from\s+\S/.test(body) ||
  /^mentioned in \[?(?:merge request|commit)\s+\S/.test(body);

export const groupDiscussionEvents = (
  discussions: readonly GitLabDiscussionDC[],
  collapseRoutineEvents = false,
) => {
  const entries: TimelineEntry[] = [];
  let index = 0;
  while (index < discussions.length) {
    const discussion = discussions[index++];
    const first = getSystemEvent(discussion);
    const body = first?.body.trim();
    if (first && body) {
      const routine = collapseRoutineEvents && isRoutineEvent(body);
      const notes = [first];
      while (index < discussions.length) {
        const next = getSystemEvent(discussions[index]);
        if (!next) break;
        const nextBody = next.body.trim();
        if (routine ? !isRoutineEvent(nextBody) : nextBody !== body) break;
        notes.push(next);
        index++;
      }
      if (routine || notes.length > 1) {
        entries.push({
          kind: 'system-stack',
          id: discussion.id,
          notes,
          ...(routine ? { routine: true } : {}),
        });
        continue;
      }
    }
    entries.push({ kind: 'discussion', id: discussion.id, discussion });
  }
  return entries;
};
