import { expect, it, vi } from 'vitest';
import {
  type CloudRequest,
  CloudRequestError,
} from '@/shared/api/forge/cloud-client';
import { createGithubInboxApi } from './inbox';

const signal = new AbortController().signal;

it('loads GitHub inbox metadata and follows the GraphQL cursor', async () => {
  const request = vi.fn().mockResolvedValue({
    data: {
      data: {
        search: {
          nodes: [
            {
              number: 42,
              title: 'Test pull request',
              isDraft: true,
              repository: { nameWithOwner: 'org/repo' },
              author: { login: 'octo' },
              headRefName: 'feature',
              baseRefName: 'main',
              reviewDecision: 'REVIEW_REQUIRED',
              comments: { totalCount: 2 },
            },
          ],
          pageInfo: { hasNextPage: true, endCursor: 'next' },
        },
      },
    },
  });
  const { listInbox } = createGithubInboxApi(request as CloudRequest);
  const first = await listInbox('octo', 'mine', 'Test', undefined, signal);
  expect(first.items).toMatchObject([
    {
      repository: 'org/repo',
      number: 42,
      draft: true,
      author: { name: 'octo' },
      sourceBranch: 'feature',
      targetBranch: 'main',
      reviewDecision: 'REVIEW_REQUIRED',
      comments: 2,
    },
  ]);
  expect(first.nextCursor).toBe('search:next');
  await listInbox('octo', 'mine', 'Test', first.nextCursor, signal);
  expect(request.mock.calls[1]).toMatchObject([
    '/graphql',
    signal,
    {
      variables: {
        search: 'is:pr is:open author:octo in:title "Test" sort:updated-desc',
        cursor: 'next',
      },
    },
  ]);
});

it('falls back to REST when GraphQL is unavailable and keeps REST pagination', async () => {
  const cursor = 'https://api.github.com/search/issues?page=2';
  const request = vi
    .fn()
    .mockRejectedValueOnce(new CloudRequestError(403))
    .mockResolvedValue({
      data: {
        items: [
          {
            repository_url: 'https://api.github.com/repos/org/repo',
            number: 42,
            title: 'Test pull request',
            draft: true,
            comments: 2,
            user: { login: 'octo' },
          },
        ],
      },
      headers: new Headers({ link: `<${cursor}>; rel="next"` }),
    });
  const { listInbox } = createGithubInboxApi(request as CloudRequest);
  const first = await listInbox('octo', 'review', '', undefined, signal);
  expect(first.items).toMatchObject([
    {
      repository: 'org/repo',
      number: 42,
      author: { name: 'octo' },
      comments: 2,
    },
  ]);
  expect(first.nextCursor).toBe(cursor);
  await listInbox('octo', 'review', '', first.nextCursor, signal);
  expect(request).toHaveBeenLastCalledWith(cursor, signal);
});
