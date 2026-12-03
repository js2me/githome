import { lazy } from 'react';

export const PipelinesPage = lazy(() =>
  import('../../../pages/pipelines/ui').then((module) => ({
    default: module.PipelinesPage,
  })),
);
