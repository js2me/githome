import { lazy } from 'solid-js';
export const VersionsPage = lazy(() =>
  import('../../../pages/versions/ui').then(({ VersionsPage }) => ({
    default: VersionsPage,
  })),
);
