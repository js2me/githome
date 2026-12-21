import { lazy } from 'react';

export const UserAnalyticsPage = lazy(() =>
  import('@/pages/user/pages/analytics/ui').then((module) => ({
    default: module.UserAnalyticsPage,
  })),
);
