import { lazy } from 'react';

export const ProjectResourcePage = lazy(() =>
  import('../../../pages/resources/ui/page').then(
    ({ ProjectResourcePage }) => ({ default: ProjectResourcePage }),
  ),
);
