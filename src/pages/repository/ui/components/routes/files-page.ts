import { lazy } from 'solid-js';
export const FilesPage = lazy(() =>
  import('../../../pages/files/ui').then((module) => ({
    default: module.FilesPage,
  })),
);
export const LocalFiles = lazy(() =>
  import('../../../pages/local-files/ui').then((module) => ({
    default: module.LocalFiles,
  })),
);
