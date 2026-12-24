import { lazy } from 'solid-js';
export const EnvironmentPage = lazy(() =>
  import('../../../../pages/environments/ui').then(({ EnvironmentPage }) => ({
    default: EnvironmentPage,
  })),
);
