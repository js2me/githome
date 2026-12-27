import { observable, reaction, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { connectionsKey } from '@/shared/lib/storage';
import { connectCache } from '../model/offline/cache';
import {
  openDatabase,
  readSnapshots,
  writeSnapshot,
} from '../model/offline/database';
import { connectNetwork } from '../model/offline/network';
import { watchConnection } from '../model/offline/reconnect';
import { accountScope } from '../model/offline/scope';

const scopes = () => new Set(connectionsKey.value.items.map(accountScope));

export async function startOfflineCache() {
  const connection = watchConnection(queryClient);
  const network = connectNetwork(connection.retryFailedReads);
  const cache = observable.box<ReturnType<typeof connectCache> | null>(null, {
    deep: false,
  });
  let disposed = false;
  let db: IDBDatabase | undefined;
  const stop = reaction(scopes, (next) => cache.get()?.updateScopes(next));
  import.meta.hot?.dispose(() => {
    disposed = true;
    network?.dispose();
    connection.dispose();
    stop();
    cache.get()?.dispose();
    db?.close();
  });
  const ready = openDatabase()
    .then((database) => {
      if (disposed) {
        database.close();
        return;
      }
      db = database;
      return readSnapshots(database);
    })
    .catch(() => undefined)
    .then((entries) => {
      if (disposed) return;
      const writable = entries && db;
      const store = connectCache(
        queryClient,
        entries ?? [],
        (hash, entry) => {
          if (writable) writeSnapshot(writable, hash, entry);
        },
        scopes(),
      );
      runInAction(() => cache.set(store));
    });
  // Read the initial network state alongside the cache, with one startup deadline.
  await Promise.race([
    Promise.all([ready, network?.ready]),
    new Promise<void>((resolve) => setTimeout(resolve, 3000)),
  ]);
  return {
    latestDiff: (scope: string) => cache.get()?.latestDiff(scope) ?? null,
    hasFailedReads: connection.hasFailedReads,
  };
}
