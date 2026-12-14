import { queryClient } from 'mobx-tanstack-query/preset';
import type { RepositoryEntry, RepositoryFilesSource } from './contracts';
import { createFilesQuery, repositoryFilesKey } from './queries';

export function createFolderQuery(
  source: RepositoryFilesSource,
  ref: string,
  path: string,
  abortSignal: AbortSignal,
) {
  return createFilesQuery(
    { source: () => source, abortSignal },
    'folder',
    () => [ref, path],
    (source, [ref, path], signal) => source.loadFolder(ref, path, signal),
    { staleTime: 30_000, retry: false },
  );
}

export function cachedRepositoryFolders(
  source: RepositoryFilesSource,
  ref: string,
) {
  return queryClient.getQueriesData<RepositoryEntry[]>({
    queryKey: repositoryFilesKey(source, 'folder', ref),
  });
}
