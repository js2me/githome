import { lazy } from 'react';

export const TeamPage = lazy(() =>
  import('../../pages/team/ui/page').then(({ TeamPage }) => ({
    default: TeamPage,
  })),
);
