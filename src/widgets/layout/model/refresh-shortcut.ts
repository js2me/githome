import { observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { connectPullToRefresh } from './pull-to-refresh';

const minimumNoticeMs = 1_000;

export class RefreshShortcut {
  @observable accessor isVisible = false;

  connect(target: EventTarget, signal: AbortSignal) {
    let refreshing = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const setVisible = (visible: boolean) =>
      runInAction(() => {
        this.isVisible = visible;
      });

    const refresh = async () => {
      if (refreshing) return;
      clearTimeout(hideTimer);
      const startedAt = Date.now();
      refreshing = true;
      setVisible(true);
      await queryClient.refetchQueries(
        { type: 'active' },
        { cancelRefetch: false },
      );
      refreshing = false;
      if (signal.aborted) return;

      const remaining = minimumNoticeMs - (Date.now() - startedAt);
      if (remaining > 0) {
        hideTimer = setTimeout(() => setVisible(false), remaining);
      } else {
        setVisible(false);
      }
    };

    target.addEventListener(
      'keydown',
      (input) => {
        const event = input as KeyboardEvent;
        if (
          !(event.ctrlKey || event.metaKey) ||
          event.code !== 'KeyR' ||
          event.altKey ||
          event.shiftKey ||
          event.isComposing ||
          event.defaultPrevented
        ) {
          return;
        }
        event.preventDefault();
        if (!event.repeat) void refresh();
      },
      { signal },
    );
    connectPullToRefresh(target, () => void refresh(), signal);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(hideTimer);
        setVisible(false);
      },
      { once: true },
    );
  }
}
