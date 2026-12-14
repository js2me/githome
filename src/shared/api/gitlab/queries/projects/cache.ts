import { queryClient } from 'mobx-tanstack-query/preset';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { isOnline } from '@/shared/lib/query/connectivity';
import { requireSavedQuery } from '@/shared/lib/query/read-saved-query';
import { isTransportError } from '@/shared/lib/query/transport-error';
import type { GitLabProjectDC } from '../../data-contracts';
import { getProject } from '../../endpoints/projects/get-project';
import { gitlabConnectionKey } from '../core/keys';

export const PROJECT_CACHE_TTL = 60 * 60 * 1000;
export const PROJECT_CACHE_OPTIONS = {
  staleTime: PROJECT_CACHE_TTL,
  gcTime: PROJECT_CACHE_TTL,
  refetchOnReconnect: true,
  refetchOnWindowFocus: false,
} as const;

const projectDetailsKey = ['gitlab-project-details'] as const;
queryClient.setQueryDefaults(projectDetailsKey, PROJECT_CACHE_OPTIONS);

export const gitlabProjectKey = (
  connection: GitLabConnection,
  projectId: number | string,
) =>
  [
    ...projectDetailsKey,
    ...gitlabConnectionKey(connection),
    String(projectId),
  ] as const;

export async function loadProjectDetails(
  connection: GitLabConnection,
  projectId: number | string,
  signal: AbortSignal,
) {
  const project = await getProject(connection, projectId, signal);
  signal.throwIfAborted();
  // A project opened by path should already be cached when its ID route mounts.
  if (Number.isSafeInteger(project.id) && project.id > 0) {
    const alias =
      String(projectId) === String(project.id)
        ? project.path_with_namespace
        : project.id;
    if (alias) {
      const key = gitlabProjectKey(connection, alias);
      if (queryClient.getQueryState(key)?.fetchStatus !== 'fetching')
        queryClient.setQueryData(key, project);
    }
  }
  return project;
}

export async function fetchCachedProject(
  connection: GitLabConnection,
  projectId: number | string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const queryKey = gitlabProjectKey(connection, projectId);
  if (!isOnline()) return requireSavedQuery<GitLabProjectDC>(queryKey);
  // Cancel this caller's wait without interrupting other consumers of the query.
  const listener = new AbortController();
  const aborted = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {
      once: true,
      signal: listener.signal,
    });
  });
  try {
    const request = queryClient.fetchQuery({
      queryKey,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        loadProjectDetails(connection, projectId, signal),
      retry: false,
    });
    return await Promise.race([request, aborted]);
  } catch (error) {
    signal.throwIfAborted();
    const saved = queryClient.getQueryData<GitLabProjectDC>(queryKey);
    if (saved && isTransportError(error)) return saved;
    throw error;
  } finally {
    listener.abort();
  }
}
