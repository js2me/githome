import { expect, it, onTestFinished, vi } from 'vitest';
import { formatReviewedFiles } from '@/shared/lib/reviewed-files/note';
import type { Globals } from '@/shared/model/globals';
import type { DraftNoteActions } from '@/shared/ui/add-to-review/model/draft';
import { MergeRequestCommentFormVM } from '../../merge-request-comment-form';
import { canStartThread } from '../../merge-request-discussions';
import type { MrInfoModel } from '../../mr-info';
import { DiscussionReplyVM } from '../discussion-reply';
import { draftNoteActions } from './actions';

function fixture() {
  const review = {
    available: true,
    saving: false,
    error: 'Draft rejected',
    clearError: vi.fn(),
    addGeneral: vi.fn<DraftNoteActions['addGeneral']>().mockResolvedValue(true),
    addDiff: vi.fn<DraftNoteActions['addDiff']>().mockResolvedValue(true),
    addReply: vi.fn<DraftNoteActions['addReply']>().mockResolvedValue(true),
  };
  const info = {
    draftReview: review,
    gitDiff: { showingPreviousDiff: false, revision: 'latest' },
    detailView: { canCommentOnDiff: true },
    selectedDiffVersionId: null as number | null,
  };
  const actions = (revision?: string) =>
    draftNoteActions(info as unknown as MrInfoModel, revision);
  const draftReview = actions();
  const onSubmit = vi.fn(async (_: string) => true);
  const general = new MergeRequestCommentFormVM({} as Globals, {
    id: 'comment',
    payload: {
      projectId: 77,
      draft: { generalDraft: '' },
      canComment: true,
      isSubmitting: false,
      submitError: null,
      onSubmit,
      onClearSubmitError: vi.fn(),
      draftReview,
    },
  });
  const reply = new DiscussionReplyVM({} as Globals, {
    id: 'reply',
    payload: {
      projectId: 77,
      discussionId: 'thread',
      isSubmitting: false,
      submitBlocked: false,
      error: null,
      onSubmit,
      onClearError: vi.fn(),
      draftReview,
    },
  });
  general.mount();
  reply.mount();
  onTestFinished(() => {
    general.unmount();
    reply.unmount();
  });
  return { general, reply, review, info, actions, onSubmit };
}

it('preserves general input on failure, clears only matching text on success and never publishes the draft', async () => {
  const { general, reply, review, onSubmit } = fixture();
  review.addGeneral.mockResolvedValueOnce(false);
  general.change('A general note');
  await general.submit(true);
  expect(general.body).toBe('A general note');
  expect(general.review.error).toBe('Draft rejected');
  expect(reply.error).toBeFalsy();
  general.change('Updated');
  expect(general.review.error).toBe('');
  expect(review.clearError).toHaveBeenCalledOnce();
  await general.submit(true);
  expect(review.addGeneral).toHaveBeenLastCalledWith('Updated');
  expect(general.body).toBe('');
  expect(onSubmit).not.toHaveBeenCalled();
  general.change('Post now');
  await general.submit();
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Post now');
});

it('retains indented code in general notes and discussion drafts', async () => {
  const { general, reply, review } = fixture();
  const body = '    /approve\n    /close  \n';
  general.change(body);
  reply.changeBody(body);
  await general.submit(true);
  await reply.submit(true);
  expect(review.addGeneral).toHaveBeenCalledExactlyOnceWith(body);
  expect(review.addReply).toHaveBeenCalledExactlyOnceWith('thread', body);
});

it('blocks empty notes, image uploads, concurrent drafts and regular submission during a save', async () => {
  const { general, review, onSubmit } = fixture();
  general.change('   ');
  await general.submit(true);
  general.change('First');
  general.review.setUploading(true);
  await general.submit(true);
  expect(review.addGeneral).not.toHaveBeenCalled();
  general.review.setUploading(false);
  const saved = Promise.withResolvers<boolean>();
  review.addGeneral.mockReturnValueOnce(saved.promise);
  const pending = general.submit(true);
  expect(general.review.pending).toBe(true);
  await general.submit(true);
  await general.submit();
  general.change('Later edit');
  saved.resolve(true);
  await pending;
  expect(general.body).toBe('Later edit');
  expect(review.addGeneral).toHaveBeenCalledExactlyOnceWith('First');
  expect(onSubmit).not.toHaveBeenCalled();
});

it('starts threads only on ordinary comments, excluding system and review metadata notes', () => {
  const note = { id: 5, body: 'Needs tests', created_at: '', updated_at: '' };
  const single = { id: 'abc', individual_note: true, notes: [note] };
  expect(canStartThread(single)).toBe(true);
  expect(canStartThread({ ...single, notes: [{ ...note, type: null }] })).toBe(
    true,
  );
  expect(canStartThread({ ...single, individual_note: false })).toBe(false);
  expect(canStartThread({ ...single, notes: [] })).toBe(false);
  for (const excluded of [
    { ...note, system: true },
    { ...note, body: formatReviewedFiles([]) },
    { ...note, type: 'DiffNote' },
    { ...note, position: { new_line: 8 } },
  ]) {
    expect(canStartThread({ ...single, notes: [excluded] })).toBe(false);
  }
});

it('saves a reply for the right discussion without posting or reopening the thread', async () => {
  const { reply, review, onSubmit } = fixture();
  const onClose = vi.fn();
  reply.setPayload({ ...reply.payload, onClose });
  reply.changeBody('A reply');
  review.addReply.mockResolvedValueOnce(false);
  await reply.submit(true);
  expect(reply.error).toBe('Draft rejected');
  expect(reply.body).toBe('A reply');
  expect(onClose).not.toHaveBeenCalled();
  await reply.submit(true);
  expect(onClose).toHaveBeenCalledOnce();
  expect(review.addReply).toHaveBeenLastCalledWith('thread', 'A reply');
  expect(reply.body).toBe('');
  expect(onSubmit).not.toHaveBeenCalled();
});

it('rechecks availability and the active revision even after an editor has opened', async () => {
  const { general, info, review, actions, onSubmit } = fixture();
  const inline = actions('latest');
  expect(inline.available).toBe(true);
  info.selectedDiffVersionId = 4;
  expect(inline.available).toBe(false);
  info.selectedDiffVersionId = null;
  info.gitDiff.revision = 'changed';
  expect(inline.available).toBe(false);
  info.gitDiff.showingPreviousDiff = true;
  general.change('Preserve');
  await general.submit(true);
  info.gitDiff.showingPreviousDiff = false;
  review.available = false;
  expect(general.review.visible).toBe(false);
  await general.submit(true);
  review.available = true;
  review.saving = true;
  await general.submit(true);
  await general.submit();
  expect(review.addGeneral).not.toHaveBeenCalled();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(general.body).toBe('Preserve');
});

it('keeps a reply if resolution is unavailable and never posts it immediately', async () => {
  const { reply, review, onSubmit } = fixture();
  reply.changeBody('Fixed');
  await reply.submit(false, true);
  await reply.submit(true, true);
  expect(onSubmit).not.toHaveBeenCalled();
  expect(review.addReply).not.toHaveBeenCalled();
  expect(reply.body).toBe('Fixed');
  reply.setPayload({
    ...reply.payload,
    draftReview: {
      ...reply.payload.draftReview!,
      canResolveReply: (id) => id === 'thread',
    },
  });
  await reply.submit(true, true);
  expect(review.addReply).toHaveBeenCalledExactlyOnceWith(
    'thread',
    'Fixed',
    true,
  );
  expect(reply.body).toBe('');
});
