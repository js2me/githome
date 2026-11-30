import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  addIssueComment,
  deleteIssueComment,
  editIssueComment,
} from './activity';
import { addIssueTodo, listIssues } from './issues';

const connection: GitLabConnection = {
  id: 'test',
  provider: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
};
const target = { projectId: 20, issueIid: 4 };
const prefix = '/api/v4/projects/20/issues';

afterEach(() => vi.unstubAllGlobals());

describe('GitLab issue API', () => {
  it('filters and pages project issues through GitLab', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ id: 4 }]), {
        headers: { 'X-Next-Page': '3', 'X-Total': '50' },
      }),
    );
    vi.stubGlobal('fetch', fetch);
    await expect(
      listIssues(
        connection,
        20,
        {
          state: 'closed',
          search: 'release notes',
          order_by: 'updated_at',
          sort: 'desc',
        },
        2,
      ),
    ).resolves.toEqual({ issues: [{ id: 4 }], hasNext: true, total: 50 });

    const [request, options] = fetch.mock.calls[0];
    const url = new URL(request, connection.gitlabUrl);
    expect(url.pathname.endsWith(prefix)).toBe(true);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      state: 'closed',
      search: 'release notes',
      scope: 'all',
      order_by: 'updated_at',
      sort: 'desc',
      page: '2',
      per_page: '20',
    });
    expect(options.headers['PRIVATE-TOKEN']).toBe(connection.gitToken);
  });

  it('writes plain notes, threads and replies to their respective endpoints', async () => {
    const fetch = vi
      .fn()
      .mockImplementation(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetch);
    await addIssueComment(connection, target, 'comment');
    await addIssueComment(connection, target, 'thread', undefined, true);
    await addIssueComment(connection, target, 'reply', 'thread-1');
    await editIssueComment(connection, target, 8, 'edit');
    await deleteIssueComment(connection, target, 9, 'thread-1');
    expect(
      fetch.mock.calls.map(([url, options]) => [
        url.slice(url.indexOf('/api/v4')),
        options.method,
      ]),
    ).toEqual([
      [`${prefix}/4/notes`, 'POST'],
      [`${prefix}/4/discussions`, 'POST'],
      [`${prefix}/4/discussions/thread-1/notes`, 'POST'],
      [`${prefix}/4/notes/8`, 'PUT'],
      [`${prefix}/4/discussions/thread-1/notes/9`, 'DELETE'],
    ]);
  });

  it('treats a pre-existing to-do as success', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 304 }));
    vi.stubGlobal('fetch', fetch);
    await expect(addIssueTodo(connection, target)).resolves.toBeUndefined();
  });
});
