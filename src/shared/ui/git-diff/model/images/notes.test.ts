import { onlineManager } from '@tanstack/query-core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FileReviewDraft } from '@/shared/lib/diff/review-session/drafts';
import type { FileGitDiff } from '../file-git-diff';
import { ImageDiscussions } from './notes';

const point = { x: 33, y: 22, width: 640, height: 480 };
function fixture() {
  const validate = vi.fn(async (_signal: AbortSignal) => true);
  const addComment = vi.fn(async () => true);
  const parent = {
    payload: {
      baseRef: 'base',
      headRef: 'head',
      canComment: true,
      mergeRequestIid: 2,
      draftReview: { available: true, saving: false },
      imageReview: { start: 'start', validate, drafts: [] },
    },
    unmountSignal: new AbortController().signal,
  };
  const file = {
    parent,
    meta: { imageThreads: [] },
    fileKey: 'img',
    draft: new FileReviewDraft(),
    images: {
      after: { status: 'ready', width: 640, height: 480 },
      close: vi.fn(),
    },
    change: { new_path: 'new.svg', old_path: 'old.svg', deleted_file: false },
    comments: { addComment },
  };
  const notes = new ImageDiscussions(file as unknown as FileGitDiff);
  notes.choose();
  notes.place(point);
  notes.setBody('A comment');
  return { notes, validate, addComment, file };
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

it('moves the pending marker without losing text and posts exactly one comment', async () => {
  const { notes, validate, addComment } = fixture();
  notes.choose();
  notes.place({ ...point, x: 44 });
  expect(notes.draft.body).toBe('A comment');
  const first = notes.submit('A comment');
  await notes.submit('A comment');
  await first;
  expect(validate).toHaveBeenCalledOnce();
  expect(addComment).toHaveBeenCalledExactlyOnceWith(
    {
      oldPath: 'old.svg',
      newPath: 'new.svg',
      body: 'A comment',
      oldLine: null,
      newLine: null,
      image: { ...point, x: 44 },
    },
    expect.any(AbortSignal),
  );
  expect(notes.draft.body).toBe('');
  expect(notes.selected).toBeUndefined();
});

it('does not publish directly when a draft is rejected', async () => {
  const { notes, addComment } = fixture();
  const save = vi.fn(async () => false);
  await notes.submit('A comment', save);
  expect(save).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ image: point }),
  );
  expect(addComment).not.toHaveBeenCalled();
  expect(notes.draft.body).toBe('A comment');
  expect(notes.selected).toMatchObject(point);
});

it.each(['offline', 'moved', 'size', 'aborted', 'failed', 'server'] as const)(
  'blocks %s submissions and preserves the draft',
  async (reason) => {
    const { notes, validate, file, addComment } = fixture();
    if (reason === 'offline') onlineManager.setOnline(false);
    if (reason === 'server') validate.mockResolvedValueOnce(false);
    if (reason === 'failed')
      validate.mockRejectedValueOnce(new Error('network'));
    const result = notes.submit('A comment');
    if (reason === 'moved') file.parent.payload.headRef = 'next';
    if (reason === 'size') file.images.after.width = 10;
    if (reason === 'aborted') notes.reset();
    await result;
    expect(addComment).not.toHaveBeenCalled();
    expect(notes.draft.body).toBe('A comment');
    expect(notes.sending).toBe(false);
  },
);
