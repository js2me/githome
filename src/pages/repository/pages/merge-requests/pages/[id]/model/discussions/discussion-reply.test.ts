import { afterEach, describe, expect, it, vi } from 'vitest';
import { MergeRequestTabSession } from '@/features/workspace-navigation/model/merge-requests/merge-request-tab-session';
import { DiscussionDrafts } from '@/shared/lib/diff/review-session/replies';
import type { Globals } from '@/shared/model/globals';
import { DiscussionReplyVM } from './discussion-reply';

let model: DiscussionReplyVM;

const mount = (onSubmit: (body: string) => Promise<boolean>) => {
  model = new DiscussionReplyVM({} as Globals, {
    id: 'discussion-reply',
    payload: {
      projectId: 1,
      discussionId: 'thread',
      isSubmitting: false,
      submitBlocked: false,
      error: null,
      onSubmit,
      onClearError: vi.fn(),
    },
  });
  model.mount();
  return model;
};

afterEach(() => model?.unmount());

describe('discussion reply', () => {
  it('isolates general comments and replies by tab, credentials and discussion', () => {
    const tab = new MergeRequestTabSession();
    const drafts = tab.commentDrafts('account-a');
    drafts.generalDraft = 'private note';
    const first = drafts.reply('one');
    first.body = 'private reply';
    first.openInDiscussion = true;
    expect(tab.commentDrafts('account-a').reply('one')).toBe(first);
    expect(drafts.reply('two').body).toBe('');
    expect(
      new MergeRequestTabSession().commentDrafts('account-a').generalDraft,
    ).toBe('');
    const after = tab.commentDrafts('rotated');
    expect(after.generalDraft).toBe('');
    expect(after.reply('one').body).toBe('');
    expect(after.reply('one').openInDiscussion).toBe(false);
  });

  it('retains a pending reply across remount and clears only the submitted draft', async () => {
    const drafts = new DiscussionDrafts();
    const draft = drafts.reply('thread');
    const pending = Promise.withResolvers<boolean>();
    const onSubmit = vi.fn(() => pending.promise);
    const original = mount(onSubmit);
    original.setPayload({ ...original.payload, draft });
    original.changeBody('Unsent reply');
    const sending = original.submit();
    original.unmount();
    const next = mount(onSubmit);
    next.setPayload({ ...next.payload, draft });
    expect(next.body).toBe('Unsent reply');
    expect(next.isBusy).toBe(true);
    await next.submit();
    expect(onSubmit).toHaveBeenCalledOnce();
    pending.resolve(true);
    await sending;
    expect(next.body).toBe('');
    expect(next.isBusy).toBe(false);
    next.changeBody('Discard');
    draft.openInDiff = true;
    next.cancel();
    expect(next.body).toBe('');
    expect(draft.openInDiff).toBe(false);
  });

  it('preserves later edits and never clears another account on a late response', async () => {
    const pending = Promise.withResolvers<boolean>();
    const old = new DiscussionDrafts().reply('thread');
    const next = new DiscussionDrafts().reply('thread');
    const reply = mount(() => pending.promise);
    reply.setPayload({ ...reply.payload, draft: old });
    reply.changeBody('Original');
    const sending = reply.submit();
    old.body = 'Changed elsewhere';
    reply.setPayload({ ...reply.payload, draft: next });
    reply.changeBody('Original');
    pending.resolve(true);
    await sending;
    expect(old.body).toBe('Changed elsewhere');
    expect(next.body).toBe('Original');
  });
  it('retains an unsent draft and clears it after a successful retry', async () => {
    const onSubmit = vi
      .fn<(body: string) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const reply = mount(onSubmit);

    reply.changeBody('A useful reply');
    await reply.submit();
    expect(reply.body).toBe('A useful reply');
    expect(reply.isBusy).toBe(false);

    await reply.submit();
    expect(onSubmit).toHaveBeenNthCalledWith(2, 'A useful reply');
    expect(reply.body).toBe('');

    onSubmit.mockResolvedValueOnce(true);
    reply.changeBody('Another reply');
    await reply.submit();
    expect(onSubmit).toHaveBeenNthCalledWith(3, 'Another reply');
    expect(reply.body).toBe('');
  });

  it('does not send blank or duplicate replies and keeps the draft while posting', async () => {
    const response = Promise.withResolvers<boolean>();
    const onSubmit = vi.fn(() => response.promise);
    const reply = mount(onSubmit);

    reply.changeBody('  ');
    await reply.submit();
    expect(onSubmit).not.toHaveBeenCalled();

    reply.changeBody('Keep this draft');
    const submit = reply.submit();
    await reply.submit();
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(reply.body).toBe('Keep this draft');

    response.resolve(false);
    await submit;
    expect(reply.body).toBe('Keep this draft');
    expect(reply.isBusy).toBe(false);
  });

  it('can draft another reply while submission is temporarily blocked', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    const reply = mount(onSubmit);
    reply.setPayload({ ...reply.payload, submitBlocked: true });

    reply.changeBody('Another thread');
    await reply.submit();
    expect(reply.body).toBe('Another thread');
    expect(reply.isBusy).toBe(false);
    expect(reply.canSubmit).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();

    reply.setPayload({ ...reply.payload, submitBlocked: false });
    expect(reply.canSubmit).toBe(true);
    await reply.submit();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Another thread');
  });
});
