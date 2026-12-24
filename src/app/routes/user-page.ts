import { lazy } from 'solid-js';
export const UserPage = lazy(() =>
  import('@/pages/user/ui').then((module) => ({
    default: module.UserPage,
  })),
);
