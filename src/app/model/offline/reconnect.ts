import {
  focusManager,
  onlineManager,
  type QueryClient,
} from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import type { ForgeConnection } from '@/shared/api/forge/connection';
import { isTransportError } from '@/shared/lib/query/transport-error';
import { accountScope, queryScope } from './scope';

export function watchConnection(client: QueryClient) {
  // An upstream failure belongs to one account. Leave the online manager
  // running so other accounts and retries still work.
  const failures = observable.map<string, string>();
  const stopTracking = client.getQueryCache().subscribe((event) => {
    const { query } = event;
    const { queryHash, state } = query;
    if (event.type === 'removed' || !query.isActive()) {
      if (failures.has(queryHash))
        runInAction(() => failures.delete(queryHash));
      return;
    }
    if (event.type !== 'updated' && event.type !== 'observerAdded') return;
    if (isTransportError(state.fetchFailureReason ?? state.error)) {
      const scope = queryScope(query.queryKey);
      if (scope) runInAction(() => failures.set(queryHash, scope));
    } else if (state.fetchStatus === 'idle' && failures.has(queryHash)) {
      runInAction(() => failures.delete(queryHash));
    }
  });
  // Invalidate before the client's normal reconnect pass, including fresh lists.
  const unsubscribe = onlineManager.subscribe((online) => {
    if (online) void client.invalidateQueries({ refetchType: 'none' });
  });
  // Losing an upstream connection while Wi-Fi stays up produces no online event.
  // Retry only failed, observed reads. Never replay mutations or permission errors.
  const retryFailedReads = () => {
    if (
      !failures.size ||
      !onlineManager.isOnline() ||
      !focusManager.isFocused()
    )
      return;
    void client.refetchQueries(
      {
        type: 'active',
        fetchStatus: 'idle',
        predicate: (query) =>
          isTransportError(query.state.error) && !!queryScope(query.queryKey),
      },
      { cancelRefetch: false },
    );
  };
  const timer = setInterval(retryFailedReads, 30_000);
  return {
    retryFailedReads,
    hasFailedReads(account: ForgeConnection) {
      return Array.from(failures.values()).includes(accountScope(account));
    },
    dispose() {
      clearInterval(timer);
      unsubscribe();
      stopTracking();
    },
  };
}
