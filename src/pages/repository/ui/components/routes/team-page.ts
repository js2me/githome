import { lazy } from 'solid-js';
export const TeamPage = lazy(() =>
  import('../../../pages/team/ui').then(({ TeamPage }) => ({
    default: TeamPage,
  })),
);
