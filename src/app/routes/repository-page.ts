import { lazy } from 'solid-js';
export const RepositoryPage = lazy(() =>
  import('@/pages/repository').then((module) => ({
    default: module.RepositoryPage,
  })),
);
