import { lazy } from 'solid-js';
export const UserAnalyticsPage = lazy(() =>
  import('@/pages/user/pages/analytics/ui').then((module) => ({
    default: module.UserAnalyticsPage,
  })),
);
