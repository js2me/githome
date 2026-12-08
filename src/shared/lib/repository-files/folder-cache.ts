import { queryClient } from 'mobx-tanstack-query/preset';
import type { RepositoryEntry, RepositoryFilesSource } from './contracts';

const folderKey = (source: RepositoryFilesSource, ref: string) =>
  ['repository-files', ...source.key, 'folder', ref] as const;

export function cacheRepositoryFolder(
  source: RepositoryFilesSource,
  ref: string,
  path: string,
  items: RepositoryEntry[],
) {
  queryClient.setQueryData([...folderKey(source, ref), path], items);
}

export function cachedRepositoryFolders(
  source: RepositoryFilesSource,
  ref: string,
) {
  return queryClient.getQueriesData<RepositoryEntry[]>({
    queryKey: folderKey(source, ref),
  });
}
