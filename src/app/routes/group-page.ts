import { lazy } from 'solid-js';
export const GroupPage = lazy(() =>
  import('@/pages/group/ui').then(({ GroupPage }) => ({
    default: GroupPage,
  })),
);
