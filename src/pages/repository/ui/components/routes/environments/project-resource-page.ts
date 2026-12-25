import { lazy } from 'solid-js';
export const ProjectResourcePage = lazy(() =>
  import('../../../../pages/resources/ui').then(({ ProjectResourcePage }) => ({
    default: ProjectResourcePage,
  })),
);
