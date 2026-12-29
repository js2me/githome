import { queryClient } from 'mobx-tanstack-query/preset';
import type { ForgeSession } from '@/shared/api/forge/adapter';
import { forgeKey } from '@/shared/lib/forge/keys';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RepositoryFilesSource } from './contracts';

export function githubFilesSource(
  session: ForgeSession,
  repository: string,
): RepositoryFilesSource | null {
  const { github } = session;
  if (!github) return null;

  const key = forgeKey(session, 'repositories', repository);
  const rootTree = (ref: string) =>
    queryClient.fetchQuery({
      queryKey: [...key, 'root-tree', ref],
      staleTime: 30_000,
      retry: false,
      queryFn: async ({ signal }) => {
        const sha = /^[a-f0-9]{40}$/i.test(ref)
          ? ref
          : await github.getBranch(repository, ref, signal);
        if (!sha)
          throw new LocalizedError('files.couldNotLoadTheFolderContents');
        return github.getCommitTree(repository, sha, signal);
      },
    });
  const tree = (sha: string) =>
    queryClient.fetchQuery({
      queryKey: [...key, 'git-tree', sha],
      staleTime: Infinity,
      retry: false,
      queryFn: ({ signal }) => github.listTree(repository, sha, signal),
    });

  const folder = async (ref: string, path: string, signal: AbortSignal) => {
    let entries = await tree(await rootTree(ref));
    for (const name of path ? path.split('/') : []) {
      signal.throwIfAborted();
      const entry = entries.find(
        (item) => item.type === 'tree' && item.path === name,
      );
      if (!entry)
        throw new LocalizedError('files.couldNotLoadTheFolderContents');
      entries = await tree(entry.sha);
    }
    signal.throwIfAborted();
    return entries;
  };

  return {
    key,
    loadDefaultBranch: (signal) => github.getDefaultBranch(repository, signal),
    contentSearchUsesDefaultBranch: true,
    async loadBranches(signal) {
      const branches = [];
      const visited = new Set<string | undefined>();
      let cursor: string | undefined;
      do {
        visited.add(cursor);
        const page = await github.listBranches(repository, cursor, signal);
        branches.push(...page.items.map(({ name }) => ({ name })));
        cursor = page.nextCursor;
      } while (cursor && !visited.has(cursor));

      return branches;
    },
    async loadCommits(ref, cursor, signal) {
      const page = await github.listBranchCommits(
        repository,
        ref,
        cursor,
        signal,
      );
      return {
        nextCursor: page.nextCursor,
        items: page.items.map(({ sha, commit }) => ({
          id: sha,
          short_id: sha.slice(0, 8),
          title: commit.message.split('\n')[0],
          author_name: commit.author?.name ?? '',
          committed_date: commit.committer?.date ?? commit.author?.date ?? '',
        })),
      };
    },
    async loadFolder(ref, path, signal) {
      const entries = await folder(ref, path, signal);
      return entries.flatMap((item) =>
        item.type === 'commit'
          ? []
          : [
              {
                path: path ? `${path}/${item.path}` : item.path,
                name: item.path,
                type: item.type,
              },
            ],
      );
    },
    async loadFile(ref, path, signal) {
      const lastSlash = path.lastIndexOf('/');
      const entries = await folder(
        ref,
        lastSlash < 0 ? '' : path.slice(0, lastSlash),
        signal,
      );
      const name = path.slice(lastSlash + 1);
      const entry = entries.find(
        (item) => item.type === 'blob' && item.path === name,
      );
      if (!entry) throw new LocalizedError('forge.previewUnavailable');
      return github.getBlob(repository, entry, signal);
    },
    async searchPaths(ref, query, signal) {
      const sha = await rootTree(ref);
      signal.throwIfAborted();
      const { paths } = await queryClient.fetchQuery({
        queryKey: [...key, 'file-paths', sha],
        staleTime: Infinity,
        retry: false,
        queryFn: ({ signal }) => github.listFilePaths(repository, sha, signal),
      });
      const term = query.toLowerCase();
      return paths
        .filter((path) => path.toLowerCase().includes(term))
        .map((path) => ({ path }));
    },
    async searchContents(_ref, query, signal) {
      const { items } = await github.searchCode(
        repository,
        query,
        undefined,
        signal,
      );
      return items.map(({ path, text_matches }) => ({
        path,
        data: text_matches?.[0]?.fragment ?? '',
      }));
    },
  };
}
