import type { QueryFilters } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';

// invalidateQueries reuses an in-flight first read. Its response can predate
// the write and mark stale data fresh for the entire cache lifetime.
export function refreshAfterWrite(filters: QueryFilters) {
  // Cancellation aborts the reads synchronously. Mark other cached lists
  // stale in this turn too, before navigation can reuse an inactive list.
  void queryClient.cancelQueries({
    ...filters,
    type: 'active',
    fetchStatus: 'fetching',
    predicate: (query) =>
      query.state.data === undefined && (filters.predicate?.(query) ?? true),
  });
  void queryClient.invalidateQueries(filters);
}
