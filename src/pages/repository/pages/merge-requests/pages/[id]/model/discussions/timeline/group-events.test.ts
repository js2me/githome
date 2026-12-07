import { describe, expect, it } from 'vitest';
import type { GitLabDiscussionDC, GitLabNoteDC } from '@/shared/api/gitlab';
import { groupDiscussionEvents } from './group-events';

const description = 'changed the description';
const event = (
  id: number,
  body = description,
  fields?: Partial<GitLabNoteDC>,
): GitLabDiscussionDC => ({
  id: String(id),
  individual_note: true,
  notes: [
    {
      id,
      body,
      system: true,
      created_at: '2026-11-26T01:04:00Z',
      updated_at: '2026-11-26T01:04:00Z',
      ...fields,
    },
  ],
});

describe('discussion event stacks', () => {
  it('groups system notes regardless of their body', () => {
    const discussions = [
      event(1, 'approved this merge request'),
      event(2, 'added 1 commit'),
      event(3, 'reset approvals from @alice by pushing to the branch'),
      event(4, 'unapproved this merge request'),
      event(5, 'added 2 commits'),
      event(6, 'unassigned @reviewer'),
      event(7, 'removed review request for @reviewer'),
      event(8, 'mentioned in !42'),
      event(9, 'left review comments'),
      event(10, 'requested changes'),
      event(11, 'marked this merge request as **draft**'),
      event(12, 'changed target branch from `old` to `new`'),
      event(13, 'closed'),
      event(14, 'merged'),
      event(15, 'unrecognized event from GitLab'),
      event(16, ''),
    ];

    expect(groupDiscussionEvents(discussions, true)).toEqual([
      {
        kind: 'system-stack',
        id: '1',
        notes: discussions.map(({ notes }) => notes[0]),
        routine: true,
      },
    ]);
  });

  it('collapses neighboring routine notes with distinct bodies only when enabled', () => {
    const discussions = [
      event(
        1,
        'added 1 commit\n\n* abc123 - Update dependencies\n\n[Compare with previous version](/diffs)',
      ),
      event(2, 'added 2 commits\n\n* def456 - Fix layout'),
      event(
        3,
        '<p>changed title from <code class="idiff">Draft: <span class="idiff left removal">Old</span></code> to <code class="idiff"><span class="idiff right addition">New</span></code></p>',
      ),
      event(4),
      event(5, 'resolved all threads'),
      event(6, 'assigned to @reviewer'),
      event(7, 'requested review from @reviewer'),
      event(8, 'mentioned in merge request group/project!20'),
      event(9, 'approved this merge request'),
      event(10, 'mentioned in commit 7543496575434965754349657543496575434965'),
      event(11, 'mentioned in commit group/project@75434965'),
    ];

    expect(groupDiscussionEvents(discussions, true)).toEqual([
      {
        kind: 'system-stack',
        id: '1',
        notes: discussions.map(({ notes }) => notes[0]),
        routine: true,
      },
    ]);
    expect(groupDiscussionEvents(discussions, false)).toEqual(
      discussions.map((discussion) => ({
        kind: 'discussion',
        id: discussion.id,
        discussion,
      })),
    );
  });

  it('keeps comments and threads with replies between routine groups', () => {
    const comment = event(2, 'unapproved this merge request', {
      system: false,
    });
    const withReply = event(6);
    withReply.notes.push(comment.notes[0]);
    const entries = groupDiscussionEvents(
      [
        event(1, 'added 1 commit'),
        comment,
        event(3),
        event(4, 'merged'),
        event(5, 'changed title from old to new'),
        withReply,
        event(7, 'mentioned in [issue #2](/issues/2)'),
      ],
      true,
    );

    expect(entries.map(({ kind, id }) => [kind, id])).toEqual([
      ['system-stack', '1'],
      ['discussion', '2'],
      ['system-stack', '3'],
      ['discussion', '6'],
      ['system-stack', '7'],
    ]);
  });

  it('combines neighboring events with the same action across authors', () => {
    const first = event(1, description, { author: { name: 'Bot' } });
    const second = event(2, description, { author: { name: 'Reviewer' } });
    const third = event(3, ` ${description}\n`, { author: { name: 'Bot' } });

    expect(groupDiscussionEvents([first, second, third])).toEqual([
      {
        kind: 'system-stack',
        id: '1',
        notes: [first.notes[0], second.notes[0], third.notes[0]],
      },
    ]);
  });

  it('keeps comments, different actions and threads with replies in order', () => {
    const comment = event(3, description, { system: false });
    const commit = event(6, 'added 1 commit');
    const withReply = event(8);
    withReply.notes.push(comment.notes[0]);

    const entries = groupDiscussionEvents([
      event(1),
      event(2),
      comment,
      event(4),
      event(5),
      commit,
      event(7),
      withReply,
      event(9),
    ]);

    expect(entries.map(({ kind, id }) => [kind, id])).toEqual([
      ['system-stack', '1'],
      ['discussion', '3'],
      ['system-stack', '4'],
      ['discussion', '6'],
      ['discussion', '7'],
      ['discussion', '8'],
      ['discussion', '9'],
    ]);
  });

  it('does not group different link targets or empty system notes', () => {
    const discussions = [
      event(1, 'mentioned in [issue #2](/first/issues/2)'),
      event(2, 'mentioned in [issue #2](/other/issues/2)'),
      event(3, ''),
      event(4, ' '),
    ];

    expect(groupDiscussionEvents(discussions)).toEqual(
      discussions.map((discussion) => ({
        kind: 'discussion',
        id: discussion.id,
        discussion,
      })),
    );
  });
});
