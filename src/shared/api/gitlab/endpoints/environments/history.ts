import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { parseFetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import { buildGitlabPath, gitlabFetch } from '../../client';
import {
  type DeploymentHistoryParams,
  getGraphqlHistory,
} from './history-graphql';
import type { EnvironmentDeployment } from './types';

const pageSize = 20;
export interface DeploymentHistoryPage {
  items: EnvironmentDeployment[];
  hasNextPage: boolean;
  nextCursor?: string;
}

export async function getDeploymentHistory(
  connection: GitLabConnection,
  params: DeploymentHistoryParams,
  signal: AbortSignal,
): Promise<DeploymentHistoryPage> {
  // Once REST pagination is in use there is no cursor for subsequent pages.
  if (params.page === 1 || params.cursor) {
    try {
      return await getGraphqlHistory(connection, params, pageSize, signal);
    } catch {
      signal.throwIfAborted();
    }
  }
  const path = `/projects/${params.projectId}/deployments`;
  const query = { environment: params.environmentName, sort: params.direction };
  const sameEnvironment = (item: EnvironmentDeployment) =>
    item.environment?.id === params.environmentId;
  if (params.orderBy === 'finished') {
    // GitLab REST requires a single final status with order_by=finished_at.
    const end = params.page * pageSize;
    const groups = await Promise.all(
      ['success', 'failed', 'canceled'].map(async (status) => {
        const items: EnvironmentDeployment[] = [];
        const perPage = 100;
        for (let page = 1; items.length <= end; page += 1) {
          const response = await gitlabFetch(
            connection,
            buildGitlabPath(path, {
              ...query,
              order_by: 'finished_at',
              status,
              page,
              per_page: perPage,
            }),
            signal,
          );
          const result = await parseFetchPageResult<EnvironmentDeployment>(
            response,
            page,
            perPage,
          );
          items.push(...result.items.filter(sameEnvironment));
          if (!result.hasNextPage || !result.items.length) break;
        }
        return items;
      }),
    );
    const date = (item: EnvironmentDeployment) =>
      Date.parse(item.finished_at ?? item.deployable?.finished_at ?? '');
    const sign = params.direction === 'asc' ? 1 : -1;
    const sorted = groups
      .flat()
      .filter(sameEnvironment)
      .filter((item) => Number.isFinite(date(item)))
      .sort((a, b) => sign * (date(a) - date(b) || a.id - b.id));
    return {
      items: sorted.slice(end - pageSize, end),
      hasNextPage: sorted.length > end,
    };
  }
  const response = await gitlabFetch(
    connection,
    buildGitlabPath(path, {
      ...query,
      order_by: 'created_at',
      page: params.page,
      per_page: pageSize,
    }),
    signal,
  );
  const page = await parseFetchPageResult<EnvironmentDeployment>(
    response,
    params.page,
    pageSize,
  );
  return {
    items: page.items.filter(sameEnvironment),
    hasNextPage: page.hasNextPage,
  };
}
