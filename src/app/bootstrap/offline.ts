import { onlineManager } from '@tanstack/query-core';
import { reaction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import { connectionsKey } from '@/shared/lib/storage';
import { connectCache } from '../model/offline/cache';
import {
  openDatabase,
  readSnapshots,
  writeSnapshot,
} from '../model/offline/database';
import { watchConnection } from '../model/offline/reconnect';
import { accountScope } from '../model/offline/scope';

const scopes = () => new Set(connectionsKey.value.items.map(accountScope));

export async function startOfflineCache() {
  onlineManager.setOnline(navigator.onLine);
  const unsubscribe = watchConnection(queryClient);
  import.meta.hot?.dispose(unsubscribe);
  let db: IDBDatabase | undefined;
  const entries = await Promise.race([
    openDatabase()
      .then(async (database) => {
        db = database;
        return readSnapshots(database);
      })
      .catch(() => undefined),
    // Do not block startup indefinitely if browser storage is unavailable.
    new Promise<undefined>((resolve) => setTimeout(resolve, 3000)),
  ]);
  const cache = connectCache(
    queryClient,
    entries ?? [],
    (hash, entry) => {
      if (db && entries) writeSnapshot(db, hash, entry);
    },
    scopes(),
  );
  const stop = reaction(scopes, cache.updateScopes);
  import.meta.hot?.dispose(() => {
    stop();
    cache.dispose();
    db?.close();
  });
}
