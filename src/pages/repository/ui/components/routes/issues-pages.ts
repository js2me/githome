import { lazy } from 'react';

export const IssuesPage = lazy(() =>
  import('../../../pages/issues/ui').then(({ IssuesPage }) => ({
    default: IssuesPage,
  })),
);

export const IssuePage = lazy(() =>
  import('../../../pages/issues/ui/components/issue-page').then(
    ({ IssuePage }) => ({
      default: IssuePage,
    }),
  ),
);
