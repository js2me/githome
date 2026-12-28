import { LocalizedError } from '@/shared/lib/i18n/localized-error';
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
  Partial<GitLabUserAnalyticsDC>;

const USER_ANALYTICS_IDLE_MS = 30_000;
const PROGRESS_INTERVAL_MS = 200;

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
  createGitlabApiQuery<AnalyticsData, Scope>({
    ...options,
    queryKey: analyticsQueryKey,
    queryFn: async (params) => {
      const { connection, scope, since, until } = params;
      const controller = new AbortController();
      const signal = AbortSignal.any([params.signal, controller.signal]);
      const publish = onProgress(JSON.stringify(analyticsQueryKey(params)));
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      let progressTimer: ReturnType<typeof setTimeout> | undefined;
      let pending: AnalyticsData | undefined;
      const flush = () => {
        clearTimeout(progressTimer);
        if (pending && !signal.aborted) publish(pending);
        pending = undefined;
        progressTimer = undefined;
      };
      const resetDeadline = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          controller.abort(
            new LocalizedError('analytics.userAnalyticsTimeout'),
          );
        }, USER_ANALYTICS_IDLE_MS);
      };
      const report = (data: AnalyticsData) => {
        if (signal.aborted) return;
        if (scope.kind === 'repository') return publish(data);
        resetDeadline();
        // Several projects can return pages together. Redraw the charts once.
        pending = data;
        progressTimer ??= setTimeout(flush, PROGRESS_INTERVAL_MS);
      };

      try {
        if (scope.kind === 'repository')
          return await getProjectAnalytics(
            connection,
            scope.projectId,
            scope.defaultBranch,
            since,
            until,
            signal,
            report,
          );
        signal.throwIfAborted();
        resetDeadline();
        // A native HTTP bridge may keep waiting even after cancellation.
        const aborted = new Promise<never>((_, reject) => {
          signal.onabort = () => reject(signal.reason);
        });
        return await Promise.race([
          getUserAnalytics(
            connection,
            scope.target,
            since,
            until,
            signal,
            report,
          ),
          aborted,
        ]);
      } catch (error) {
        flush();
        throw error;
      } finally {
        signal.onabort = null;
        clearTimeout(idleTimer);
        clearTimeout(progressTimer);
        controller.abort();
      }
    },
  });
