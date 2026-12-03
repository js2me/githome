import { skipToken } from '@tanstack/query-core';
import { createQuery, queryClient } from 'mobx-tanstack-query/preset';
import { fetchPaginatedItems } from '@/shared/api/gitlab/fetch-paginated-items';
import { gitlabProfileKey } from '@/shared/api/gitlab/queries/connection-profile-query';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  type ActivityCalendar,
  activityWindow,
  buildActivityCalendar,
  type GitLabActivityEvent,
} from './calendar';

export const createHomeActivityQuery = (
  getConnection: () => GitLabConnection | null,
  getUserId: () => number | undefined,
  abortSignal: AbortSignal,
) =>
  createQuery<ActivityCalendar>(queryClient, () => {
    const connection = getConnection();
    const userId = getUserId();
    const queryKey = ['home-activity', ...gitlabProfileKey(connection), userId];
    return {
      abortSignal,
      enabled: Boolean(connection && userId),
      queryKey,
      staleTime: ({ state }) => (state.data?.partial ? 0 : 5 * 60 * 1000),
      retry: false,
      queryFn:
        connection && userId
          ? async ({ signal }) => {
              const range = activityWindow(new Date());
              let nextUpdate = 0;
              const events = await fetchPaginatedItems<GitLabActivityEvent>(
                connection,
                `/users/${userId}/events`,
                { after: range.after, sort: 'desc' },
                signal,
                (items) => {
                  const now = Date.now();
                  if (now < nextUpdate) return;
                  nextUpdate = now + 250;
                  const cached =
                    queryClient.getQueryData<ActivityCalendar>(queryKey);
                  if (cached?.today === range.today && !cached.partial) return;
                  queryClient.setQueryData(
                    queryKey,
                    buildActivityCalendar(range, items, true),
                  );
                },
              );
              return buildActivityCalendar(range, events);
            }
          : skipToken,
    };
  });
