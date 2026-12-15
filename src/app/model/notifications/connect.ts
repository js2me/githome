import { compareStructural, reaction, runInAction } from 'mobx';
import { notificationLabels } from '@/entities/notifications/model/labels';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLanguage } from '@/shared/lib/i18n';
import { watchDesktop } from './desktop';
import { openNotification } from './navigation';

export function connectNotifications(workspace: Workspace) {
  const { settings, notifications: store } = workspace.stores;
  const { platform } = store;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  reaction(
    () =>
      settings.connections.map(({ id, credentialsRevision }) => [
        id,
        credentialsRevision,
      ]),
    store.prune,
    { signal, fireImmediately: true, equals: compareStructural },
  );
  if (!platform) return () => lifetime.abort();

  const active = new Map<string, () => void>();
  let stopClicks: (() => void) | undefined;
  let generation = 0;
  const open = (value: unknown) => {
    if (!signal.aborted) openNotification(workspace, value);
  };
  const listen = () => {
    if (platform.kind === 'android') {
      const handle = platform.api.addListener('open', open).catch(() => {
        if (!signal.aborted)
          runInAction(() => {
            store.error = true;
          });
      });
      return () => void handle.then((listener) => listener?.remove());
    }
    const { api } = platform;
    const receive = () =>
      void api
        .takePending()
        .then((targets) => targets.forEach(open))
        .catch(() => {});
    const unsubscribe = api.subscribe(receive);
    receive();
    return unsubscribe;
  };

  // Only local preferences are observed when disabled. In particular, there is
  // no disabled QueryObserver waiting for window focus or connectivity changes.
  const refresh = () => {
    if (!document.hidden) void store.refresh();
  };
  reaction(
    () => store.enabled && store.projects.length > 0,
    (enabled) => {
      if (enabled) void store.refresh();
      if (platform.kind !== 'android' || typeof document === 'undefined')
        return;
      if (enabled)
        document.addEventListener('visibilitychange', refresh, { signal });
      else document.removeEventListener('visibilitychange', refresh);
    },
    { signal, fireImmediately: true },
  );

  reaction(
    () => ({
      watches: store.watches,
      language:
        platform.kind === 'android' && store.watches.length
          ? getLanguage()
          : undefined,
      checking: store.enabled && store.projects.length > 0 && !store.state,
    }),
    ({ watches, checking }) => {
      if (checking) return;
      if (watches.length && !stopClicks) stopClicks = listen();
      if (!watches.length) {
        stopClicks?.();
        stopClicks = undefined;
      }
      if (platform.kind === 'desktop') {
        const targets = new Map(
          watches.map((watch) => [JSON.stringify(watch.subscription), watch]),
        );
        for (const [id, stop] of active) {
          if (targets.has(id)) continue;
          stop();
          active.delete(id);
        }
        for (const [id, watch] of targets) {
          if (!active.has(id))
            active.set(id, watchDesktop(watch, platform.api, store));
        }
        return;
      }

      const current = ++generation;
      store.syncing = true;
      store.syncError = false;
      const items = watches.map(({ connection, subscription }) => ({
        subscription: JSON.stringify(subscription),
        gitlabUrl: normalizeGitlabBaseUrl(connection.gitlabUrl),
        token: connection.gitToken,
      }));
      void platform.api
        .sync({ items, labels: items.length ? notificationLabels() : {} })
        .then((state) => {
          if (current === generation)
            runInAction(() => {
              store.state = state;
            });
        })
        .catch(() => {
          if (current === generation)
            runInAction(() => {
              store.syncError = true;
            });
        })
        .finally(() => {
          if (current === generation)
            runInAction(() => {
              store.syncing = false;
            });
        });
    },
    { fireImmediately: true, equals: compareStructural, signal },
  );
  return () => {
    lifetime.abort();
    generation++;
    stopClicks?.();
    for (const stop of active.values()) stop();
    active.clear();
  };
}
