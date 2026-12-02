import { expect, it, vi } from 'vitest';
import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import { resolveBitbucketCommitHash } from './commit';

const prefix = '728c8bad1813';
const hash = `${prefix}${'a'.repeat(28)}`;
const signal = new AbortController().signal;
const repository = 'fork space/project';
const endpoint = `/2.0/repositories/fork%20space/project/commit/${prefix}`;

const stubRequest = (response?: string) => {
  const calls = vi.fn();
  const request: CloudRequest = async <T>(
    input: string,
    requestSignal: AbortSignal,
  ) => {
    calls(input, requestSignal);
    return { data: { hash: response } as T, headers: new Headers() };
  };
  return { request, calls };
};

it('resolves a Bitbucket PR abbreviation in the source repository', async () => {
  const { request, calls } = stubRequest(hash.toUpperCase());

  await expect(
    resolveBitbucketCommitHash(
      request,
      repository,
      prefix.toUpperCase(),
      signal,
    ),
  ).resolves.toBe(hash);
  expect(calls).toHaveBeenCalledExactlyOnceWith(endpoint, signal);
});

it.each([prefix, '0'.repeat(40), undefined])(
  'rejects a non-matching or incomplete response: %s',
  async (response) => {
    const { request } = stubRequest(response);

    await expect(
      resolveBitbucketCommitHash(request, repository, prefix, signal),
    ).rejects.toThrow();
  },
);

it('does not request an already exact SHA or interpret a ref as a SHA', async () => {
  const { request, calls } = stubRequest();
  await expect(
    resolveBitbucketCommitHash(request, repository, hash, signal),
  ).resolves.toBe(hash);
  await expect(
    resolveBitbucketCommitHash(request, repository, 'feature/foo', signal),
  ).rejects.toThrow();
  expect(calls).not.toHaveBeenCalled();
});
