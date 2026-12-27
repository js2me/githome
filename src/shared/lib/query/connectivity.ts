import { onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';

const online = observable.box(onlineManager.isOnline());
const unsubscribe = onlineManager.subscribe((value) =>
  runInAction(() => online.set(value)),
);
import.meta.hot?.dispose(unsubscribe);

export const isOnline = () => online.get();
