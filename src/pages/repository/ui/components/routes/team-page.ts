import { lazy } from 'react';

export const TeamPage = lazy(() =>
  import('../../../pages/team/ui').then(({ TeamPage }) => ({
    default: TeamPage,
  })),
);
