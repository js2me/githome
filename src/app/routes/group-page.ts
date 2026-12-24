import { lazy } from 'solid-js';
export const GroupPage = lazy(() =>
  import('@/pages/group').then(({ GroupPage }) => ({
    default: GroupPage,
  })),
);
