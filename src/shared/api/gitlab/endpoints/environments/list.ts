import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { fetchGitlabWebResponse } from '../../client';
import { environmentsWebPath } from './paths';
import { getRestEnvironmentList } from './rest-list';
import type {
  EnvironmentListItem,
  EnvironmentListPage,
  EnvironmentListParams,
  ProjectEnvironment,
} from './types';

export const environmentPageSize = 20;

interface NativeList {
  environments: (
    | { name: string; size: number; latest: ProjectEnvironment }
    | ProjectEnvironment
  )[];
  active_count: number;
  stopped_count: number;
  can_stop_stale_environments?: boolean;
  review_app?: { can_setup_review_app?: boolean; has_review_app?: boolean };
}

export async function getEnvironmentList(
  connection: GitLabConnection,
  params: EnvironmentListParams,
  signal: AbortSignal,
): Promise<EnvironmentListPage> {
  const { projectPath, folder, scope, search, page } = params;
  const base = environmentsWebPath(projectPath);
  const path = folder ? `${base}/folders/${encodeURIComponent(folder)}` : base;
  try {
    const response = await fetchGitlabWebResponse(connection, `${path}.json`, {
      query: {
        nested: folder ? undefined : true,
        scope,
        search: search || undefined,
        page,
        per_page: environmentPageSize,
      },
      signal,
    });
    const result = (await response.json()) as NativeList;
    if (!Array.isArray(result?.environments))
      throw new Error('Invalid environments response');
    const items = result.environments.map<EnvironmentListItem>((item) => {
      if ('latest' in item) {
        return item.latest.environment_type
          ? { kind: 'folder', name: item.name, size: item.size }
          : { kind: 'environment', value: item.latest };
      }
      return { kind: 'environment', value: item };
    });
    // GitLab's web endpoint searches only from three characters, as does its UI.
    const next = response.headers.get('X-Next-Page');
    const poll = Number(response.headers.get('Poll-Interval'));
    return {
      items,
      active: result.active_count,
      stopped: result.stopped_count,
      hasNextPage:
        next !== null ? next !== '' : items.length === environmentPageSize,
      pollInterval: Number.isFinite(poll) && poll >= 1000 ? poll : undefined,
      canClean: result.can_stop_stale_environments,
      canEnableReview:
        result.review_app?.can_setup_review_app &&
        !result.review_app.has_review_app,
    };
  } catch {
    signal.throwIfAborted();
    return getRestEnvironmentList(
      connection,
      params,
      environmentPageSize,
      signal,
    );
  }
}
