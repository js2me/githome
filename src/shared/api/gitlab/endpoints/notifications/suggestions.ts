import { queryClient } from 'mobx-tanstack-query/preset';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { fetchGitlabJson } from '../../client';
import { gitlabConnectionKey } from '../../queries/core/keys';

export function notificationSuggestions(
  connection: GitLabConnection,
  projectId: number,
  kind: 'branch' | 'tag' | 'job',
  search: string,
  signal: AbortSignal,
) {
  const resource =
    kind === 'job'
      ? 'jobs'
      : kind === 'branch'
        ? 'repository/branches'
        : 'repository/tags';
  const term = kind === 'job' ? '' : search.trim();
  const queryKey = [
    'notification-suggestions',
    ...gitlabConnectionKey(connection),
    projectId,
    resource,
    term,
  ];
  signal.throwIfAborted();
  signal.addEventListener(
    'abort',
    () => queryClient.removeQueries({ queryKey, exact: true }),
    { once: true },
  );
  return queryClient.fetchQuery({
    queryKey,
    queryFn: async (context) => {
      const result = await fetchGitlabJson<{ name: string }[]>(
        connection,
        `/projects/${projectId}/${resource}`,
        {
          query: {
            per_page: kind === 'job' ? 100 : 20,
            search: term || undefined,
          },
          signal: AbortSignal.any([signal, context.signal]),
        },
      );
      return [...new Set(result.map(({ name }) => name).filter(Boolean))];
    },
    gcTime: 0,
    retry: false,
    networkMode: 'always',
  });
}
