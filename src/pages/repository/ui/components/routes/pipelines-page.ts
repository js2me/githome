import { lazy } from 'solid-js';
export const PipelinesPage = lazy(() =>
  import('../../../pages/pipelines/ui').then((module) => ({
    default: module.PipelinesPage,
  })),
);
