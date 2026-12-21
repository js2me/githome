import type { parseUserReference } from '@/shared/lib/navigation/user-profile';
import type { GitLabProjectAnalyticsDC } from '../data-contracts';
import { getProjectAnalytics } from '../endpoints/projects/get-project-analytics';
import {
  type GitLabUserAnalyticsDC,
  getUserAnalytics,
} from '../endpoints/users/get-user-analytics';
import {
  type CreateGitlabApiQueryOptions,
  createGitlabApiQuery,
} from './core/create-query';
import { gitlabConnectionKey } from './core/keys';

export type AnalyticsScope =
  | { kind: 'repository'; projectId: number; defaultBranch: string | null }
  | {
      kind: 'user';
      target: NonNullable<ReturnType<typeof parseUserReference>>;
    };

export type AnalyticsData = GitLabProjectAnalyticsDC &
  Partial<
    Pick<GitLabUserAnalyticsDC, 'user' | 'projectPaths' | 'partialProjects'>
  >;

type Scope = {
  scope: AnalyticsScope;
  since: string;
  until: string;
};

export const analyticsQueryKey = ({
  connection,
  scope,
  since,
  until,
}: Parameters<Options['queryKey']>[0]) =>
  scope.kind === 'repository'
    ? ([
        'repository-analytics',
        ...gitlabConnectionKey(connection),
        scope.projectId,
        scope.defaultBranch,
        since,
        until,
      ] as const)
    : ([
        'user-analytics',
        ...gitlabConnectionKey(connection),
        scope.target.id ?? scope.target.username?.toLowerCase(),
        since,
        until,
      ] as const);

type Options = CreateGitlabApiQueryOptions<AnalyticsData, Scope>;

export const createAnalyticsQuery = ({
  onProgress,
  ...options
}: Omit<Options, 'queryKey' | 'queryFn'> & {
  onProgress: (key: string) => (analytics: AnalyticsData) => void;
}) =>
  createGitlabApiQuery({
    ...options,
    queryKey: analyticsQueryKey,
    queryFn: async (params) => {
      const { connection, scope, since, until } = params;
      const controller = new AbortController();
      const signal = AbortSignal.any([params.signal, controller.signal]);
      const publish = onProgress(JSON.stringify(analyticsQueryKey(params)));
      const report = (data: AnalyticsData) => {
        if (!signal.aborted) publish(data);
      };

      try {
        return scope.kind === 'repository'
          ? await getProjectAnalytics(
              connection,
              scope.projectId,
              scope.defaultBranch,
              since,
              until,
              signal,
              report,
            )
          : await getUserAnalytics(
              connection,
              scope.target,
              since,
              until,
              signal,
              report,
            );
      } finally {
        controller.abort();
      }
    },
  });
