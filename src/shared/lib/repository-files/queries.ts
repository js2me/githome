import {
  createScopedInfiniteQuery,
  createScopedQuery,
} from '@/shared/lib/query/create-scoped-query';
import type { GetRepositoryFilesSource, RepositoryCommit } from './contracts';

export interface FilesQueryOptions {
  source: GetRepositoryFilesSource;
  abortSignal: AbortSignal;
}

const disabledKey = ['repository-files', null] as const;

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
    queryKey: ({ source, args }) => [
      'repository-files',
      ...source.key,
      resource,
      ...args,
    ],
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
    queryKey: ({ source, ref }) => [
      'repository-files',
      ...source.key,
      'commits',
      ref,
    ],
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
