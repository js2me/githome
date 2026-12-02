import { lazy } from 'react';

export const UserPage = lazy(() =>
  import('@/pages/user/ui/user-page').then((module) => ({
    default: module.UserPage,
  })),
);
