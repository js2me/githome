import { observable, runInAction } from '@xmob/core';
import { expect, it, onTestFinished, vi } from 'vitest';
import type {
  CreateDiffCommentInput,
  ReviewFileChange,
} from '@/shared/api/forge/review-contracts';
import {
  FileReviewState,
  type ReviewedFiles,
} from '@/shared/ui/review-file-button/model/vm';
import type { FileGitDiff } from '..';
import { FileGitDiffComments } from './comments';

const change: ReviewFileChange = {
  old_path: 'before.ts',
  new_path: 'after.ts',
  diff: '',
  new_file: false,
  renamed_file: true,
  deleted_file: false,
};

const lineComment: CreateDiffCommentInput = {
  body: 'New comment',
  oldPath: change.old_path,
  newPath: change.new_path,
  oldLine: null,
  newLine: 3,
};

const makeFixture = (autoReviewEnabled = true, pendingMark?: boolean) => {
  const pending = observable.box(pendingMark);
  const setReviewed = vi.fn<ReviewedFiles['setReviewed']>(
    (_change, _head, _base, reviewed) =>
      runInAction(() => pending.set(reviewed)),
  );
  const store: ReviewedFiles = {
    files: new Map(),
    isReady: true,
    pendingStatus: () => pending.get(),
    fingerprint: vi.fn(),
    setReviewed,
  };
  const fileReview = { store, head: 'head', base: 'base' };
  const onReviewedChange = vi.fn();
  const state = new FileReviewState(() => ({
    review: store,
    head: fileReview.head,
    base: fileReview.base,
    change,
    onReviewedChange,
  }));
  onTestFinished(() => state.dispose());

  const unmount = new AbortController();
  const onAddComment = vi
    .fn<(input: CreateDiffCommentInput) => Promise<boolean>>()
    .mockResolvedValue(true);
  const onReplyThread = vi
    .fn<(discussionId: string, body: string) => Promise<boolean>>()
    .mockResolvedValue(true);
  const draft = { fileComment: { body: '  File comment  ' }, fileOpen: true };
  const comments = new FileGitDiffComments({
    change,
    draft,
    meta: { change },
    parent: {
      unmountSignal: unmount.signal,
      payload: {
        fileReview,
        autoReviewEnabled,
        onAddComment,
        onReplyThread,
        onClearSubmitError: vi.fn(),
      },
    },
  } as unknown as FileGitDiff);
  return {
    comments,
    store,
    draft,
    onAddComment,
    onReplyThread,
    onReviewedChange,
    setReviewed,
    state,
    unmount,
  };
};

it('sends a file-level comment and requests auto-review suppression even for an unread file', async () => {
  const { comments, draft, onAddComment, onReviewedChange, setReviewed } =
    makeFixture();

  await comments.submitFileComment(draft.fileComment.body);

  expect(onAddComment).toHaveBeenCalledExactlyOnceWith({
    ...lineComment,
    body: '  File comment  ',
    newLine: null,
  });
  expect(setReviewed).toHaveBeenCalledExactlyOnceWith(
    change,
    'head',
    'base',
    false,
  );
  expect(onReviewedChange).toHaveBeenLastCalledWith(false, true);
  expect(draft).toEqual({ fileComment: { body: '' }, fileOpen: false });
});

it.each(['line comment', 'thread reply'] as const)(
  'a successful %s supersedes an in-progress viewed mark',
  async (kind) => {
    const {
      comments,
      onAddComment,
      onReplyThread,
      onReviewedChange,
      setReviewed,
      state,
    } = makeFixture(true, true);
    const pending = Promise.withResolvers<boolean>();
    onAddComment.mockReturnValue(pending.promise);
    onReplyThread.mockReturnValue(pending.promise);

    const sent =
      kind === 'line comment'
        ? comments.addComment(lineComment)
        : comments.replyToThread('thread-id', 'New reply');
    if (kind === 'line comment')
      expect(onAddComment).toHaveBeenCalledExactlyOnceWith(lineComment);
    else
      expect(onReplyThread).toHaveBeenCalledExactlyOnceWith(
        'thread-id',
        'New reply',
      );
    expect(state.checked).toBe(true);
    expect(setReviewed).not.toHaveBeenCalled();

    pending.resolve(true);

    expect(await sent).toBe(true);
    expect(setReviewed).toHaveBeenCalledExactlyOnceWith(
      change,
      'head',
      'base',
      false,
    );
    expect(state.checked).toBe(false);
    expect(onReviewedChange).toHaveBeenLastCalledWith(false, true);
  },
);

it('keeps the viewed mark when the reply fails', async () => {
  const { comments, onReplyThread, setReviewed, state } = makeFixture(
    true,
    true,
  );
  onReplyThread.mockResolvedValue(false);

  expect(await comments.replyToThread('thread-id', 'New reply')).toBe(false);
  expect(setReviewed).not.toHaveBeenCalled();
  expect(state.checked).toBe(true);
});

it('keeps the viewed mark when auto-review is off', async () => {
  const { comments, setReviewed, state } = makeFixture(false, true);

  expect(await comments.addComment(lineComment)).toBe(true);
  expect(setReviewed).not.toHaveBeenCalled();
  expect(state.checked).toBe(true);
});

it('does not publish a review change when sync was enabled while a comment was pending', async () => {
  const { comments, onAddComment, setReviewed, store } = makeFixture(
    true,
    true,
  );
  const pending = Promise.withResolvers<boolean>();
  onAddComment.mockReturnValue(pending.promise);
  const sent = comments.addComment(lineComment);
  Object.assign(store, { syncSignal: new AbortController().signal });
  pending.resolve(true);
  expect(await sent).toBe(true);
  expect(setReviewed).not.toHaveBeenCalled();
});

it('leaves viewed status alone if navigation unmounts the diff before the comment completes', async () => {
  const { comments, onAddComment, setReviewed, unmount } = makeFixture(
    true,
    true,
  );
  const pending = Promise.withResolvers<boolean>();
  onAddComment.mockReturnValue(pending.promise);

  const sent = comments.addComment(lineComment);
  unmount.abort();
  pending.resolve(true);

  expect(await sent).toBe(true);
  expect(setReviewed).not.toHaveBeenCalled();
});
