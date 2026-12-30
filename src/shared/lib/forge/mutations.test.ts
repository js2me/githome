import { queryClient } from 'mobx-tanstack-query/preset';
import { expect, it, onTestFinished, vi } from 'vitest';
import { bitbucketInlinePayload } from '@/shared/api/bitbucket/review/discussions';
import type { ForgeSession } from '@/shared/api/forge/adapter';
import { githubCommentPayload } from '@/shared/api/github/workspace/diff';
import { createForgeCommentMutation } from './mutations';

const body = '    /approve  \n';

it.each(['gitlab', 'github', 'bitbucket'] as const)(
  'preserves the provider-specific treatment of Markdown whitespace in %s',
  async (provider) => {
    const controller = new AbortController();
    onTestFinished(() => {
      controller.abort();
      queryClient.clear();
    });
    const createComment = vi.fn().mockResolvedValue({ id: '1', body });
    const session = {
      id: 'review',
      provider,
      adapter: { createComment },
    } as unknown as ForgeSession;
    const ref = { repositoryId: 'project', number: 7 };
    const mutation = createForgeCommentMutation(controller.signal);
    await mutation.mutate({ session, ref, body });
    expect(createComment).toHaveBeenCalledExactlyOnceWith(
      ref,
      provider === 'gitlab' ? body : '/approve',
      controller.signal,
    );
  },
);

it('keeps GitHub and Bitbucket file-comment payloads unchanged', () => {
  const input = {
    body,
    oldLine: null,
    newLine: null,
    oldPath: 'a.ts',
    newPath: 'a.ts',
  };
  expect(githubCommentPayload('head', input).body).toBe('/approve');
  expect(bitbucketInlinePayload(input).content.raw).toBe('/approve');
});
