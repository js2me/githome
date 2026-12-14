import type { QueryKey } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

// The offline store restores data when a query is added to the cache.
// Unlike ensureQueryData, this also returns immediately on an offline miss.
export function readSavedQuery<T>(queryKey: QueryKey) {
  const query = queryClient.getQueryCache().build<T>(queryClient, { queryKey });
  return query.state.data;
}

export function requireSavedQuery<T>(queryKey: QueryKey) {
  const data = readSavedQuery<T>(queryKey);
  if (data === undefined) throw new LocalizedError('connection.offline');
  return data;
}
