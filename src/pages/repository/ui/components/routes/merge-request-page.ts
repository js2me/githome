import { lazy } from 'react';

export const MergeRequestPage = lazy(() =>
  import('../../../pages/merge-requests/pages/[id]/ui').then((module) => ({
    default: module.MergeRequestPage,
  })),
);
