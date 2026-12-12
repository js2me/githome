import type { QueryClient } from '@tanstack/query-core';
import type { Snapshot } from './database';
import { queryScope } from './scope';

const maxAge = 30 * 24 * 60 * 60 * 1000;
const maxBytes = 64 * 1024 * 1024;

function estimateBytes(hash: string, data: unknown) {
  const length =
    typeof data === 'string' ? data.length : JSON.stringify(data).length;
  const blob =
    data instanceof Blob ? data : (data as { blob?: Blob } | null)?.blob;
  return 2 * (hash.length + length) + (blob instanceof Blob ? blob.size : 0);
}

export function connectCache(
  client: QueryClient,
  restored: Snapshot[],
  write: (hash: string, entry?: Snapshot) => void,
  scopes: Set<string>,
  limit = maxBytes,
) {
  const snapshots = new Map<string, Snapshot>();
  let bytes = 0;
  const remove = (hash: string) => {
    bytes -= snapshots.get(hash)?.size ?? 0;
    snapshots.delete(hash);
    write(hash);
  };
  const retain = (entry: Snapshot) => {
    const { hash, size } = entry;
    bytes -= snapshots.get(hash)?.size ?? 0;
    snapshots.delete(hash);
    snapshots.set(hash, entry);
    bytes += size;
    while (bytes > limit || snapshots.size > 2000) {
      const oldest = snapshots.keys().next().value;
      if (oldest === undefined) break;
      remove(oldest);
    }
  };

  for (const entry of restored.sort((a, b) => a.updatedAt - b.updatedAt)) {
    if (scopes.has(entry.scope) && Date.now() - entry.updatedAt < maxAge)
      retain(entry);
    else remove(entry.hash);
  }

  const cache = client.getQueryCache();
  const dispose = cache.subscribe((event) => {
    const { query } = event;
    const { queryHash: hash, state, queryKey } = query;
    // Restore on demand, including after TanStack garbage-collects an inactive tab.
    if (event.type === 'added') {
      const entry = snapshots.get(hash);
      if (
        entry &&
        state.data === undefined &&
        entry.scope === queryScope(queryKey)
      ) {
        if (Date.now() - entry.updatedAt >= maxAge) return remove(hash);
        query.setState({
          data: entry.data,
          dataUpdatedAt: entry.updatedAt,
          dataUpdateCount: 1,
          status: 'success',
        });
      }
      return;
    }
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    const scope = queryScope(queryKey);
    if (!scope || !scopes.has(scope)) return;
    const data = state.data;
    if (
      queryKey[0] === 'merge-request-changes' &&
      !(data as { complete?: boolean })?.complete
    )
      return;
    const previous = snapshots.get(hash);
    if (
      previous &&
      previous.data === data &&
      state.dataUpdatedAt - previous.updatedAt < 60_000
    )
      return;
    try {
      const size = estimateBytes(hash, data);
      if (size > limit / 4) return remove(hash);
      const entry = { hash, scope, data, size, updatedAt: state.dataUpdatedAt };
      retain(entry);
      write(hash, entry);
    } catch {
      // Non-serializable results remain available in the query client.
    }
  });
  return {
    dispose,
    updateScopes(next: Set<string>) {
      scopes = next;
      for (const [hash, entry] of snapshots) {
        if (!next.has(entry.scope)) remove(hash);
      }
    },
  };
}
