import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Globals } from '@/shared/model/globals';
import { DiscussionReplyVM } from './discussion-reply';

let model: DiscussionReplyVM;

const mount = (onSubmit: (body: string) => Promise<boolean>) => {
  model = new DiscussionReplyVM({} as Globals, {
    id: 'discussion-reply',
    payload: {
      projectId: 1,
      isSubmitting: false,
      error: null,
      onSubmit,
      onClearError: vi.fn(),
    },
  });
  model.mount();
  model.open();
  return model;
};

afterEach(() => model?.unmount());

describe('discussion reply', () => {
  it('retains an unsent draft and clears it after a successful retry', async () => {
    const onSubmit = vi
      .fn<(body: string) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const reply = mount(onSubmit);

    reply.changeBody('A useful reply');
    await reply.submit();
    expect(reply.isOpen).toBe(true);
    expect(reply.body).toBe('A useful reply');
    expect(reply.isBusy).toBe(false);

    await reply.submit();
    expect(onSubmit).toHaveBeenNthCalledWith(2, 'A useful reply');
    expect(reply.isOpen).toBe(false);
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
    reply.cancel();
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(reply.body).toBe('Keep this draft');

    response.resolve(false);
    await submit;
    reply.cancel();
    expect(reply.isOpen).toBe(false);
    expect(reply.body).toBe('');
  });
});
