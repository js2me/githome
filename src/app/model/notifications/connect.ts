import { compareStructural, reaction, runInAction } from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { getLanguage } from '@/shared/lib/i18n';
import { androidDelivery, foregroundChecks } from './android';
import { desktopDelivery } from './desktop';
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

  const deliver =
    platform.kind === 'desktop'
      ? desktopDelivery(platform.api, store, signal)
      : androidDelivery(platform.api, store, signal);
  let stopListening: (() => void) | undefined;
  const open = (value: unknown) => {
    if (!signal.aborted) openNotification(workspace, value);
  };
  const listen = () => {
    if (platform.kind === 'android') {
      let listening = true;
      const stopChecks = foregroundChecks(platform.api, store, deliver);
      const handles = [
        platform.api.addListener('open', open),
        platform.api.addListener('fastStopped', () => {
          if (listening && !signal.aborted) void store.refresh();
        }),
      ].map((handle) =>
        handle.catch(() => {
          if (listening && !signal.aborted)
            runInAction(() => {
              store.error = true;
            });
        }),
      );
      return () => {
        listening = false;
        stopChecks();
        for (const handle of handles)
          void handle.then((listener) => listener?.remove()).catch(() => {});
      };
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
      enabled: store.enabled,
      watches: store.watches,
      language:
        platform.kind === 'android' && store.watches.length
          ? getLanguage()
          : undefined,
      checking:
        store.enabled &&
        store.projects.length > 0 &&
        !store.state &&
        !store.error,
    }),
    ({ watches, checking }) => {
      if (checking) return;
      if (watches.length && !stopListening) stopListening = listen();
      if (!watches.length) {
        stopListening?.();
        stopListening = undefined;
      }
      void deliver(watches);
    },
    { fireImmediately: true, equals: compareStructural, signal },
  );
  return () => {
    lifetime.abort();
    stopListening?.();
  };
}
