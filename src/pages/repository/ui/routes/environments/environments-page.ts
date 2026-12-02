import { lazy } from 'react';

export const EnvironmentsPage = lazy(() =>
  import('../../../pages/environments/ui/list/page').then(
    ({ EnvironmentsPage }) => ({
      default: EnvironmentsPage,
    }),
  ),
);
