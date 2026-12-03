import { lazy } from 'react';

export const EnvironmentPage = lazy(() =>
  import('../../../../pages/environments/ui').then(({ EnvironmentPage }) => ({
    default: EnvironmentPage,
  })),
);
