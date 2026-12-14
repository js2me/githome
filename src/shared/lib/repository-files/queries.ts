import { type MessageKey, t } from '@/shared/lib/i18n';
import {
  createScopedInfiniteQuery,
  createScopedQuery,
} from '@/shared/lib/query/create-scoped-query';
import { isReadUnavailable } from '@/shared/lib/query/transport-error';
import type {
  GetRepositoryFilesSource,
  RepositoryCommit,
  RepositoryFilesSource,
} from './contracts';

export interface FilesQueryOptions {
  source: GetRepositoryFilesSource;
  abortSignal: AbortSignal;
}

const disabledKey = ['repository-files', null] as const;

export function repositoryFilesKey(
  source: RepositoryFilesSource,
  resource: string,
  ...args: string[]
) {
  return ['repository-files', ...source.key, resource, ...args] as const;
}

export function filesQueryStatus(
  query: {
    data: unknown;
    isPaused: boolean;
    error: unknown;
    failureReason: unknown;
  },
  fallback: MessageKey,
) {
  if (isReadUnavailable(query))
    return query.data === undefined
      ? { message: t('connection.notSaved'), error: false }
      : null;
  const { error } = query;
  return error
    ? {
        message: error instanceof Error ? error.message : t(fallback),
        error: true,
      }
    : null;
}

export function createFilesQuery<Args extends readonly string[], Result>(
  options: FilesQueryOptions,
  resource: string,
  getArgs: () => Args | null,
  load: (
    source: NonNullable<ReturnType<GetRepositoryFilesSource>>,
    args: Args,
    signal: AbortSignal,
  ) => Promise<Result>,
  queryOptions?: { staleTime: number; retry: boolean },
) {
  return createScopedQuery({
    abortSignal: options.abortSignal,
    scope: () => {
      const source = options.source();
      const args = source && getArgs();
      return source && args ? { source, args } : null;
    },
    disabledKey,
    queryKey: ({ source, args }) =>
      repositoryFilesKey(source, resource, ...args),
    queryFn: ({ source, args }, signal) => load(source, args, signal),
    queryOptions,
  });
}

export function createFilesCommitsQuery(
  options: FilesQueryOptions,
  branchRef: () => string | null,
) {
  return createScopedInfiniteQuery({
    abortSignal: options.abortSignal,
    scope: () => {
      const source = options.source();
      const ref = branchRef();
      return source && ref ? { source, ref } : null;
    },
    disabledKey,
    queryKey: ({ source, ref }) => repositoryFilesKey(source, 'commits', ref),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (
      lastPage: { items: RepositoryCommit[]; nextCursor?: string },
      _allPages,
      _lastParam,
      allParams,
    ) =>
      allParams.includes(lastPage.nextCursor) ? undefined : lastPage.nextCursor,
    queryFn: ({ source, ref }, cursor, signal) =>
      source.loadCommits(ref, cursor, signal),
  });
}
