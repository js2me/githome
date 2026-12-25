import { lazy } from 'solid-js';
export const RepositoryPage = lazy(() =>
  import('@/pages/repository/ui').then((module) => ({
    default: module.RepositoryPage,
  })),
);
