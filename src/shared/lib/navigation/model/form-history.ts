import { observable, runInAction } from '@xmob/core';
import { blockHistoryWhile } from 'mobx-location-history';
import { onCleanup } from 'solid-js';
import type { Router } from '../router';

// Native form fields are not observable. Re-check after the browser and Solid
// have applied the edit, without copying passwords or file contents into state.
export function protectFormHistory(options: {
  history: Router['history'];
  dirty: () => boolean;
  busy: () => boolean;
  writing?: () => boolean;
  confirm: (leave: () => void) => void;
  close: () => void;
}) {
  const revision = observable.box(0);
  let queued = false;
  let active = true;
  const blocked = () => options.busy() || options.writing?.();
  const release = () => {
    if (!active) return;
    active = false;
    unblock();
  };
  const unblock = blockHistoryWhile(
    () => {
      revision.get();
      return options.writing?.() || options.dirty();
    },
    {
      history: options.history,
      blocker: (transition) => {
        if (!active || blocked()) return;
        const leave = () => {
          if (!active || blocked()) return;
          release();
          options.close();
          queueMicrotask(() => transition.retry());
        };
        if (options.dirty()) options.confirm(leave);
        else leave();
      },
    },
  );
  onCleanup(release);
  return () => {
    if (queued || !active) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (active) runInAction(() => revision.set(revision.get() + 1));
    });
  };
}
