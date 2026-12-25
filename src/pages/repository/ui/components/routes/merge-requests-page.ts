import { lazy } from 'solid-js';
export const MergeRequestsPage = lazy(() =>
  import('../../../pages/merge-requests/ui').then((module) => ({
    default: module.MergeRequestsPage,
  })),
);
