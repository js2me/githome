import { lazy } from 'react';

export const FilesPage = lazy(() =>
  import('../../../pages/files/ui').then((module) => ({
    default: module.FilesPage,
  })),
);
