import type { Query, QueryClient } from '@tanstack/query-core';
import { savedReviewDiff } from '@/shared/api/gitlab/queries/merge-requests/diff-key';
import { isTransportError } from '@/shared/lib/query/transport-error';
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

  const restore = (query: Query) => {
    const { queryHash: hash, state, queryKey } = query;
    const entry = snapshots.get(hash);
    if (
      !entry ||
      state.data !== undefined ||
      entry.scope !== queryScope(queryKey) ||
      (state.error && !isTransportError(state.error))
    )
      return;
    if (Date.now() - entry.updatedAt >= maxAge) return remove(hash);
    // A failed read must remain eligible for retry even if disk data arrives later.
    query.setState({
      data: entry.data,
      dataUpdatedAt: entry.updatedAt,
      dataUpdateCount: 1,
      status: state.error ? 'error' : 'success',
    });
  };
  const save = (query: Query) => {
    const { queryHash: hash, state, queryKey } = query;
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
  };

  const cache = client.getQueryCache();
  const dispose = cache.subscribe((event) => {
    if (event.type === 'added') restore(event.query);
    if (event.type === 'updated' && event.action.type === 'success')
      save(event.query);
  });
  // IndexedDB can finish after the UI starts. Fill missing reads and persist
  // responses that arrived in the meantime, without replacing live data.
  for (const query of cache.getAll()) {
    if (query.state.data === undefined) restore(query);
    else save(query);
  }
  return {
    dispose,
    // A background tab can refresh the MR head before its patch arrives.
    // Look up the last complete patch only on opening a review. Reuse the
    // retained data so eviction and credential rotation apply here too.
    latestDiff(scope: string) {
      const cutoff = Date.now() - maxAge;
      for (const entry of [...snapshots.values()].reverse()) {
        if (entry.updatedAt <= cutoff) continue;
        const diff = savedReviewDiff(entry.hash, entry.data);
        if (diff?.scope === scope) return diff;
      }
      return null;
    },
    updateScopes(next: Set<string>) {
      scopes = next;
      for (const [hash, entry] of snapshots) {
        if (!next.has(entry.scope)) remove(hash);
      }
    },
  };
}
