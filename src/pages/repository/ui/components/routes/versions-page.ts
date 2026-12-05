import { lazy } from 'react';

export const VersionsPage = lazy(() =>
  import('../../../pages/versions/ui').then(({ VersionsPage }) => ({
    default: VersionsPage,
  })),
);
