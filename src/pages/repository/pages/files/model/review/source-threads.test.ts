import { describe, expect, it } from 'vitest';
import type {
  GitLabDiscussionDC,
  GitLabNotePositionDC,
} from '@/shared/api/gitlab';
import { placeSourceThreads } from './source-threads';

const discussion = (
  id: string,
  position: GitLabNotePositionDC,
  resolved = false,
): GitLabDiscussionDC => ({
  id,
  individual_note: false,
  notes: [
    {
      id: 1,
      position: {
        new_path: 'new.ts',
        old_path: 'old.ts',
        head_sha: 'head',
        base_sha: 'base',
        ...position,
      },
      body: id,
      created_at: '',
      updated_at: '',
      resolvable: true,
      resolved,
    },
  ],
});

describe('MR threads in source view', () => {
  const head = {
    side: 'new' as const,
    ref: 'head',
    path: 'new.ts',
    content: 'one\r\ntwo\r\n',
  };
  const base = { ...head, side: 'old' as const, ref: 'base', path: 'old.ts' };

  it('places open and resolved threads once on the matching source lines', () => {
    const threads = [
      discussion('open', { new_line: 2, old_line: 1 }),
      discussion(
        'resolved',
        { line_range: { end: { new_line: 2, old_line: 1 } } },
        true,
      ),
    ];
    const duplicates = [...threads, threads[1]];
    for (const [source, line] of [
      [head, 2],
      [base, 1],
    ] as const) {
      const { atFile, byLine } = placeSourceThreads(duplicates, source);
      expect(atFile).toEqual([]);
      expect(byLine.get(line)).toMatchObject([
        { discussionId: 'open', resolved: false },
        { discussionId: 'resolved', resolved: true },
      ]);
    }
  });

  it('keeps threads without a matching source line at file level', () => {
    const { atFile, byLine } = placeSourceThreads(
      [
        discussion('old-revision', { head_sha: 'previous', new_line: 1 }),
        discussion('deleted-line', { old_line: 1 }),
        discussion('past-end', { new_line: 3 }),
        discussion('file', { position_type: 'file' }),
      ],
      head,
    );
    expect(byLine.size).toBe(0);
    expect(atFile.map(({ discussionId }) => discussionId)).toEqual([
      'old-revision',
      'deleted-line',
      'past-end',
      'file',
    ]);
  });
});
