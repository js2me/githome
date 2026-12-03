import { lazy } from 'react';

export const ProjectResourcePage = lazy(() =>
  import('../../../../pages/resources/ui').then(({ ProjectResourcePage }) => ({
    default: ProjectResourcePage,
  })),
);
