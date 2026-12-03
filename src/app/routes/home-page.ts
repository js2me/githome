import { lazy } from 'react';

export const HomePage = lazy(() =>
  import('@/pages/home/ui').then((module) => ({
    default: module.HomePage,
  })),
);
