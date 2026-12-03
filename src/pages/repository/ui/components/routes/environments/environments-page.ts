import { lazy } from 'react';

export const EnvironmentsPage = lazy(() =>
  import('../../../../pages/environments/ui/components/list/page').then(
    ({ EnvironmentsPage }) => ({
      default: EnvironmentsPage,
    }),
  ),
);
