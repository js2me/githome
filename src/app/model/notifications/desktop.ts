import { QueryObserver } from '@tanstack/query-core';
import { runInAction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import { notificationLabels } from '@/entities/notifications/model/labels';
import {
  messageFor,
  poll,
  type Snapshot,
} from '@/entities/notifications/model/monitor/poll';
import type {
  NotificationStore,
  Watch,
} from '@/entities/notifications/model/store';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { fetchNotificationData } from '@/shared/api/gitlab/endpoints/notifications/transport';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { DesktopNotifications } from '@/shared/lib/notifications/contracts';

const interval = 60_000;

export function watchDesktop(
  { connection, subscription }: Watch,
  api: DesktopNotifications,
  store: NotificationStore,
) {
  const key = [
    'notification-monitor',
    ...gitlabConnectionKey(connection),
    subscription.projectId,
    subscription.events.length ? 'merge' : 'ci',
  ];
  const id = JSON.stringify(key);
  let snapshot: Snapshot = {};
  let resume = 0;
  let alive = true;
  const observer = new QueryObserver(queryClient, {
    queryKey: key,
    queryFn: async ({ signal }) => {
      if (Date.now() < resume) return null;
      try {
        return await fetchNotificationData(
          connection,
          poll(subscription, snapshot),
          signal,
        );
      } catch (error) {
        if (error instanceof GitLabApiError) {
          if (error.status === 429)
            resume = Date.now() + (error.retryAfterMs ?? interval);
          if ([401, 403, 404].includes(error.status))
            resume = Date.now() + 5 * interval;
        }
        throw error;
      }
    },
    refetchInterval: () => Math.max(interval, resume - Date.now()),
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: 'always',
    retry: false,
    gcTime: 0,
    structuralSharing: false,
  });

  const unsubscribe = observer.subscribe((result) => {
    if (!alive || !result.isFetchedAfterMount || result.fetchStatus !== 'idle')
      return;
    if (result.isError) {
      runInAction(() => store.failures.add(id));
      return;
    }
    if (!result.data || snapshot === result.data.snapshot) return;
    snapshot = result.data.snapshot;
    runInAction(() => store.failures.delete(id));
    for (const change of result.data.changes) {
      if (!alive) return;
      void api
        .show(messageFor(subscription, change, notificationLabels()))
        .catch(() => {
          if (alive) runInAction(() => store.failures.add(id));
        });
    }
  });
  return () => {
    alive = false;
    unsubscribe();
    queryClient.removeQueries({ queryKey: key, exact: true });
    runInAction(() => store.failures.delete(id));
  };
}
