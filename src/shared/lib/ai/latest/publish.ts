import type { QueryKey } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';

export const createAiReviewPublisher = <Review extends object>(
  queryKey: QueryKey,
  revisionKey: (review: Review) => string,
  mayPublish: () => boolean,
) => {
  const current = queryClient.getQueryData<Review>(queryKey);
  if (!current || !mayPublish()) return undefined;

  return (next: Review) => {
    if (!mayPublish() || revisionKey(current) === revisionKey(next)) return;
    // Avoid overwriting an independent refresh that completed while loading
    // the AI context. Returning undefined leaves the query cache untouched.
    queryClient.setQueryData<Review>(queryKey, (cached) =>
      cached === current ? next : undefined,
    );
  };
};
