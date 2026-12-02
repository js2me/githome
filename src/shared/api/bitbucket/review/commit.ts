import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { repositoryPath } from '../paths';

export const isBitbucketFullCommitHash = (hash: string) =>
  /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(hash);

export const isBitbucketShortCommitHash = (hash: string) =>
  /^[a-f0-9]{7,39}$/i.test(hash);

export const getBitbucketCommitHash = async (
  request: CloudRequest,
  repository: string,
  hash: string,
  signal: AbortSignal,
) => {
  if (!isBitbucketFullCommitHash(hash) && !isBitbucketShortCommitHash(hash)) {
    throw new LocalizedError('review.fileVersionIsUnavailable');
  }
  const prefix = hash.toLowerCase();
  const { data } = await request<{ hash?: unknown } | null>(
    `${repositoryPath(repository)}/commit/${prefix}`,
    signal,
  );
  const full = typeof data?.hash === 'string' ? data.hash.toLowerCase() : '';
  if (!full || !isBitbucketFullCommitHash(full) || !full.startsWith(prefix)) {
    throw new LocalizedError('review.fileVersionIsUnavailable');
  }
  return full;
};

export const resolveBitbucketCommitHash = async (
  request: CloudRequest,
  repository: string,
  hash: string,
  signal: AbortSignal,
) => {
  return isBitbucketFullCommitHash(hash)
    ? hash.toLowerCase()
    : getBitbucketCommitHash(request, repository, hash, signal);
};
