import { lazy } from 'react';

export const IssuesPage = lazy(() =>
  import('../../pages/issues/ui/issues-page').then(({ IssuesPage }) => ({
    default: IssuesPage,
  })),
);

export const IssuePage = lazy(() =>
  import('../../pages/issues/ui/issue-page').then(({ IssuePage }) => ({
    default: IssuePage,
  })),
);
