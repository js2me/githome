import { lazy } from 'react';

export const MergeRequestsPage = lazy(() =>
  import('../../../pages/merge-requests/ui').then((module) => ({
    default: module.MergeRequestsPage,
  })),
);
