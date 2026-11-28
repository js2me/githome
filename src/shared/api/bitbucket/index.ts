import type { CloudCredentials } from '../forge/connection';
import { createBitbucketClient } from './client';
import { createBitbucketMutations } from './mutations';
import { createBitbucketQueries } from './queries';
import { createBitbucketReviewApi } from './review/api';

export const createBitbucketAdapter = (
  connection: Extract<CloudCredentials, { provider: 'bitbucket' }>,
) => {
  const request = createBitbucketClient(connection);
  return {
    ...createBitbucketQueries(request, connection.workspace),
    ...createBitbucketMutations(request),
    ...createBitbucketReviewApi(request),
  };
};

export type BitbucketAdapter = ReturnType<typeof createBitbucketAdapter>;
