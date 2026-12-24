import { lazy } from 'solid-js';
export const AnalyticsPage = lazy(() =>
  import('../../../pages/analytics/ui').then((module) => ({
    default: module.AnalyticsPage,
  })),
);
