import { QueryObserver } from '@tanstack/query-core';
import { runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { notificationLabels } from '@/entities/notifications/model/labels';
import {
  messageFor,
  poll,
  type Snapshot,
  withoutApproval,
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

export function desktopDelivery(
  api: DesktopNotifications,
  store: NotificationStore,
  signal: AbortSignal,
) {
  const active = new Map<string, () => void>();
  const pauses = new Map<string, number>();
  let enabled = store.enabled;
  signal.addEventListener(
    'abort',
    () => {
      for (const stop of active.values()) stop();
      active.clear();
      pauses.clear();
    },
    { once: true },
  );
  return (watches: Watch[]) => {
    const targets = new Map(
      watches.map((watch) => [JSON.stringify(watch.subscription), watch]),
    );
    if ((!store.enabled && enabled) || (!watches.length && active.size)) {
      void api.clear().catch(() => {});
    }
    enabled = store.enabled;
    for (const [id, stop] of active) {
      if (targets.has(id)) continue;
      stop();
      active.delete(id);
    }
    const accounts = new Set(watches.map((watch) => watch.connection.id));
    for (const id of pauses.keys()) if (!accounts.has(id)) pauses.delete(id);
    for (const [id, watch] of targets) {
      if (!active.has(id))
        active.set(id, watchDesktop(watch, api, store, pauses));
    }
  };
}

function watchDesktop(
  { connection, subscription }: Watch,
  api: DesktopNotifications,
  store: NotificationStore,
  pauses: Map<string, number>,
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
  const resumeAt = () => Math.max(resume, pauses.get(connection.id) ?? 0);
  const pauseAccount = (error: GitLabApiError) => {
    const delay =
      error.status === 429
        ? Math.max(interval, error.retryAfterMs ?? interval)
        : 5 * interval;
    pauses.set(connection.id, Math.max(resumeAt(), Date.now() + delay));
  };
  const observer = new QueryObserver(queryClient, {
    queryKey: key,
    queryFn: async ({ signal }) => {
      if (Date.now() < resumeAt()) return null;
      try {
        return await fetchNotificationData(
          connection,
          poll(subscription, snapshot),
          signal,
          pauseAccount,
        );
      } catch (error) {
        if (
          error instanceof GitLabApiError &&
          (error.status === 403 || error.status === 404)
        )
          resume = Date.now() + 5 * interval;
        throw error;
      }
    },
    refetchInterval: () => Math.max(interval, resumeAt() - Date.now()),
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
    for (const item of result.data.changes) {
      if (!alive) return;
      const change =
        item.approvalExpiresAt !== undefined &&
        Date.now() > item.approvalExpiresAt
          ? withoutApproval(item)
          : item;
      if (!change) continue;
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
