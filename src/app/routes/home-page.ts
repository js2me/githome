import { lazy } from 'solid-js';
export const HomePage = lazy(() =>
  import('@/pages/home/ui').then((module) => ({
    default: module.HomePage,
  })),
);
