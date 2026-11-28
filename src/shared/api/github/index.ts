import type { CloudCredentials } from '../forge/connection';
import { createGithubClient } from './client';
import { createGithubMutations } from './mutations';
import { createGithubQueries } from './queries';
import { createGithubCiApi } from './workspace/ci/api';
import { createGithubViewedNoteApi } from './workspace/comments/viewed-note';
import { createGithubCommitsApi } from './workspace/commits/api';
import { createGithubInboxApi } from './workspace/navigation/inbox';
import { createGithubPullActionsApi } from './workspace/pull-request/api';
import { createGithubMetadataApi } from './workspace/pull-request/metadata';
import { createGithubRepositoryApi } from './workspace/repository';
import { createGithubReviewApi } from './workspace/review';
import { createGithubReviewStateApi } from './workspace/review-state';
import { createGithubCodeSearchApi } from './workspace/search/code';

export const createGithubAdapter = (
  connection: Extract<CloudCredentials, { provider: 'github' }>,
) => {
  const request = createGithubClient(connection);
  return {
    ...createGithubQueries(request),
    ...createGithubCommitsApi(request),
    ...createGithubInboxApi(request),
    ...createGithubCiApi(request),
    ...createGithubCodeSearchApi(request),
    ...createGithubPullActionsApi(request),
    ...createGithubMetadataApi(request),
    ...createGithubMutations(request),
    ...createGithubRepositoryApi(request),
    ...createGithubReviewApi(request),
    ...createGithubReviewStateApi(request),
    ...createGithubViewedNoteApi(request),
  };
};

export type GithubAdapter = ReturnType<typeof createGithubAdapter>;
