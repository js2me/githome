import { appStorage } from '@/shared/lib/storage';

export type ReviewDiffScope = readonly [
  provider: 'gitlab' | 'github' | 'bitbucket',
  connectionId: string,
  repositoryId: string | number,
  requestNumber: number,
];

export const reviewSideBySideKey = (scope: ReviewDiffScope) =>
  appStorage.key(`review:side-by-side:${JSON.stringify(scope)}`, false);
