import { expect, it } from 'vitest';
import type {
  ReviewDiscussion,
  ReviewFileChange,
  ReviewNotePosition,
} from '@/shared/api/forge/review-contracts';
import {
  collectThreadsForLine,
  createReviewDiscussionIndex,
  getLineKeyFromDiffLine,
  getThreadsForChange,
} from './diff-discussions';

const discussion = (
  id: string,
  position: ReviewNotePosition,
  system = false,
): ReviewDiscussion => ({
  id,
  individual_note: false,
  notes: [
    {
      id: 1,
      body: 'comment',
      created_at: '',
      updated_at: '',
      position,
      system,
    },
  ],
});

it('keeps both sides of a context line available for discussions', () => {
  const line = {
    type: 'context',
    text: 'same',
    oldLine: 7,
    newLine: 10,
  } as const;
  const thread = {
    discussionId: 'id',
    notes: [],
    resolved: false,
    resolvable: true,
  };
  const threads = new Map([
    ['old.ts:old:7', [thread]],
    ['new.ts:new:10', [thread]],
  ]);

  expect(getLineKeyFromDiffLine('old.ts', 'new.ts', line)).toBe(
    'new.ts:new:10',
  );
  expect(
    getLineKeyFromDiffLine('old.ts', 'new.ts', { ...line, newLine: null }),
  ).toBe('old.ts:old:7');
  expect(collectThreadsForLine('old.ts', 'new.ts', line, threads)).toEqual([
    thread,
  ]);
  expect(collectThreadsForLine('old.ts', 'new.ts', line, new Map())).toEqual(
    [],
  );
});

it('matches both rename paths in input order without duplicates and keeps path collisions', () => {
  const discussions = [
    discussion('new', { new_path: '/new.ts', new_line: 3 }),
    discussion('system', { old_path: 'old.ts' }, true),
    discussion('both', {
      old_path: 'old.ts',
      new_path: 'b/new.ts',
      old_line: 2,
    }),
    discussion('old', { old_path: 'b/old.ts' }),
  ];
  const index = createReviewDiscussionIndex(discussions);
  const change: ReviewFileChange = {
    old_path: 'old.ts',
    new_path: 'new.ts',
    diff: '',
    renamed_file: true,
    new_file: false,
    deleted_file: false,
  };
  const matches = index.forChange(change);
  expect(matches.map(({ id }) => id)).toEqual(['new', 'both', 'old']);
  expect(
    index
      .forChange({ old_path: 'new.ts', new_path: 'collision.ts' })
      .map(({ id }) => id),
  ).toEqual(['new', 'both']);
  expect(
    index.hasChange({
      old_path: 'elsewhere/old.ts',
      new_path: 'elsewhere/new.ts',
    }),
  ).toBe(false);
  const { fileThreads, threadIndex } = getThreadsForChange(matches, change);
  expect(fileThreads.map(({ discussionId }) => discussionId)).toEqual(['old']);
  expect([...threadIndex.keys()]).toEqual(['new.ts:new:3', 'old.ts:old:2']);
});
