import { focusManager, onlineManager } from '@tanstack/query-core';
import { runInAction } from '@xmob/core';
import { notificationLabels } from '@/entities/notifications/model/labels';
import type {
  NotificationStore,
  Watch,
} from '@/entities/notifications/model/store';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { AndroidNotifications } from '@/shared/lib/notifications/platform';
import { appStorage } from '@/shared/lib/storage';

// A crash between persisting "off" and clearing Android's encrypted copy must
// not orphan a periodic job. Clean launches with delivery off require no IPC.
const registered = appStorage.key('android-notification-registration', false);

// Use the same native reader and cursors as the scheduled job. The WebView
// only wakes it while the app is visible and an account is subscribed.
export function foregroundChecks(
  api: AndroidNotifications,
  store: NotificationStore,
  sync: (watches: Watch[]) => void,
) {
  let timer: ReturnType<typeof setInterval> | undefined;
  const check = () => {
    if (store.syncing || !store.watches.length) return;
    if (store.syncError) {
      sync(store.watches);
      return;
    }
    void api.check().catch(() => {
      if (store.watches.length)
        runInAction(() => {
          store.syncError = true;
        });
    });
  };
  const schedule = (immediate: boolean) => {
    clearInterval(timer);
    if (!focusManager.isFocused() || !onlineManager.isOnline()) return;
    if (immediate) check();
    timer = setInterval(check, 60_000);
  };
  // Sync already checks on initial registration and on cold starts.
  schedule(false);
  const stopFocus = focusManager.subscribe(schedule);
  const stopOnline = onlineManager.subscribe(schedule);
  return () => {
    clearInterval(timer);
    stopFocus();
    stopOnline();
  };
}

export function androidDelivery(
  api: AndroidNotifications,
  store: NotificationStore,
  signal: AbortSignal,
) {
  let generation = 0;
  let needsCleanup = registered.value;
  return async (watches: Watch[]) => {
    if (!watches.length && !needsCleanup) return;
    const current = ++generation;
    const items = watches.map(({ connection, subscription }) => ({
      subscription: JSON.stringify(subscription),
      gitlabUrl: normalizeGitlabBaseUrl(connection.gitlabUrl),
      token: connection.gitToken,
    }));
    runInAction(() => {
      store.syncing = true;
      store.syncError = false;
    });
    const active = () => current === generation && !signal.aborted;
    try {
      if (items.length && !needsCleanup) {
        registered.value = true;
        needsCleanup = true;
      }
      const state = await api.sync({
        items,
        labels: items.length ? notificationLabels() : {},
      });
      if (!active()) return;
      if (!items.length) {
        registered.reset();
        needsCleanup = false;
      }
      runInAction(() => {
        store.state = state;
      });
    } catch {
      if (active())
        runInAction(() => {
          store.syncError = true;
        });
    } finally {
      if (active())
        runInAction(() => {
          store.syncing = false;
        });
    }
  };
}
