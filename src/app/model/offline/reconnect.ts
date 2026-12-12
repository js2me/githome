import { onlineManager, type QueryClient } from '@tanstack/query-core';
import { queryScope } from './scope';

function isTransportError(error: unknown) {
  if (error instanceof TypeError)
    return /fetch|network|load failed/i.test(error.message);
  if (!(error instanceof Error) || !('status' in error)) return false;
  return error.status === 502 || error.status === 503 || error.status === 504;
}

export function watchConnection(client: QueryClient) {
  // Invalidate before the client's normal reconnect pass, including fresh lists.
  const unsubscribe = onlineManager.subscribe((online) => {
    if (online) void client.invalidateQueries({ refetchType: 'none' });
  });
  // Losing an upstream connection while Wi-Fi stays up produces no online event.
  // Retry only failed, observed reads. Never replay mutations or permission errors.
  const timer = setInterval(() => {
    if (!onlineManager.isOnline()) return;
    void client.refetchQueries(
      {
        type: 'active',
        fetchStatus: 'idle',
        predicate: (query) =>
          isTransportError(query.state.error) && !!queryScope(query.queryKey),
      },
      { cancelRefetch: false },
    );
  }, 30_000);
  return () => {
    clearInterval(timer);
    unsubscribe();
  };
}
