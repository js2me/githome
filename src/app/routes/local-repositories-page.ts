import { lazy } from 'solid-js';

export const LocalRepositoriesPage = lazy(() =>
  import('@/features/git-overview/ui').then((module) => ({
    default: module.GitOverview,
  })),
);
