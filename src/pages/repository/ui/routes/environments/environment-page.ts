import { lazy } from 'react';

export const EnvironmentPage = lazy(() =>
  import('../../../pages/environments/ui/page').then(({ EnvironmentPage }) => ({
    default: EnvironmentPage,
  })),
);
