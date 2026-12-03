import { skipToken } from '@tanstack/query-core';
import { createQuery, queryClient } from 'mobx-tanstack-query/preset';
import { fetchPaginatedItems } from '@/shared/api/gitlab/fetch-paginated-items';
import { gitlabProfileKey } from '@/shared/api/gitlab/queries/connection-profile-query';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  activityWindow,
  buildActivityCalendar,
  type GitLabActivityEvent,
} from './calendar';

export const createHomeActivityQuery = (
  getConnection: () => GitLabConnection | null,
  getUserId: () => number | undefined,
  abortSignal: AbortSignal,
) =>
  createQuery(queryClient, () => {
    const connection = getConnection();
    const userId = getUserId();
    return {
      abortSignal,
      enabled: Boolean(connection && userId),
      queryKey: ['home-activity', ...gitlabProfileKey(connection), userId],
      staleTime: 5 * 60 * 1000,
      retry: false,
      queryFn:
        connection && userId
          ? async ({ signal }) => {
              const range = activityWindow(new Date());
              const events = await fetchPaginatedItems<GitLabActivityEvent>(
                connection,
                `/users/${userId}/events`,
                { after: range.after },
                signal,
              );
              return buildActivityCalendar(range, events);
            }
          : skipToken,
    };
  });
