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
