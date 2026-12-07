import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BitbucketAdapter } from '@/shared/api/bitbucket';
import { CloudRequestError } from '@/shared/api/forge/cloud-client';
import type { ForgePullRequest } from '@/shared/api/forge/contracts';
import type { GithubAdapter } from '@/shared/api/github';
import type { GitLabProjectDC } from '@/shared/api/gitlab';
import { loadLatestBitbucketAiReview } from './bitbucket';
import { loadLatestGithubAiReview } from './github';
import { loadLatestGitlabAiReview } from './gitlab';

const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const next = 'c'.repeat(40);
const signal = new AbortController().signal;
const resource = { repositoryId: 'team/project', number: 7 };
const patch = {
  old_path: 'src/demo.ts',
  new_path: 'src/demo.ts',
  diff: '@@ -1 +1 @@\n-old\n+new',
  new_file: false,
  renamed_file: false,
  deleted_file: false,
};
const request = {
  number: resource.number,
  state: 'open',
  title: 'Test MR',
  description: 'Latest',
  webUrl: 'https://example.test/team/project/pull/7',
  sourceBranch: 'feature',
  targetBranch: 'main',
  changedFiles: 1,
  revision: { head, base, headRepository: 'fork/project' },
} satisfies ForgePullRequest;

afterEach(() => vi.unstubAllGlobals());

describe('refresh AI thread context with forge data', () => {
  it('reads GitLab HEAD again after the requested diff, then verifies a missing path in the source project', async () => {
    const gitlabProject = {
      id: 31,
      path_with_namespace: 'team/project',
    } as GitLabProjectDC;
    const fetch = vi.fn(async (url: string) => {
      const path = new URL(url, 'https://proxy.test').pathname;
      if (path.endsWith('/merge_requests/7'))
        return Response.json({
          iid: 7,
          title: 'GitLab test',
          web_url: 'https://gitlab.test/team/project/-/merge_requests/7',
          diff_refs: { base_sha: base, start_sha: base, head_sha: head },
          source_project_id: 41,
          source_branch: 'feature',
          state: 'opened',
          changes_count: '1',
        });
      if (path.endsWith('/merge_requests/7/diffs'))
        return Response.json([patch]);
      if (path.endsWith('/projects/31/merge_requests/7/discussions'))
        return Response.json([
          {
            id: 'thread-1',
            notes: [
              {
                id: 123,
                body: 'Please add a test',
                author: { username: 'reviewer' },
                position: { new_path: 'src/demo.ts', new_line: 1 },
              },
              { id: 124, body: 'Added a test' },
            ],
          },
        ]);
      if (path.endsWith('/projects/41'))
        return Response.json({ id: 41, path_with_namespace: 'fork/project' });
      if (path.endsWith(`/projects/41/repository/commits/${head}`))
        return Response.json({ id: head });
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    const result = await loadLatestGitlabAiReview(
      {
        id: 'gitlab',
        provider: 'gitlab',
        gitToken: 'secret',
        gitlabUrl: 'https://gitlab.test',
      },
      gitlabProject,
      7,
      signal,
    );
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(result.context.workspace.push).toEqual({
      repositoryUrl: 'https://gitlab.test/fork/project.git',
      branch: 'feature',
    });
    expect(result.context.workspace.revision).toBe(head);
    expect(result.complete).toBe(true);
    const report = await result.readDiscussions?.(signal);
    expect(JSON.parse(report ?? '')).toEqual({
      truncated: false,
      discussions: [
        {
          id: 'thread-1',
          notes: [
            {
              id: 123,
              body: 'Please add a test',
              author: 'reviewer',
              position: { new_path: 'src/demo.ts', new_line: 1 },
            },
            { id: 124, body: 'Added a test' },
          ],
        },
      ],
    });
    expect(report).not.toContain('secret');
    await expect(result.loadHeadFile?.('src/demo.ts')).resolves.toEqual({
      status: 'missing',
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          `/projects/41/repository/files/src%2Fdemo.ts/raw?ref=${head}`,
        ),
        expect.stringContaining(`/projects/41/repository/commits/${head}`),
      ]),
    );
  });

  it('retries a GitHub PR that changed during pagination and probes its actual fork', async () => {
    const latest = {
      ...request,
      revision: { ...request.revision, head: next },
    };
    const getPullRequest = vi
      .fn()
      .mockResolvedValueOnce(request)
      .mockResolvedValue(latest);
    const listChanges = vi
      .fn()
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [patch] });
    const getCommitFile = vi.fn().mockRejectedValue(new CloudRequestError(404));
    const getFileBlobId = vi.fn().mockResolvedValue('existing-blob-id');
    const github = {
      getPullRequest,
      listChanges,
      getCommitFile,
      getFileBlobId,
    } as unknown as GithubAdapter;
    const result = await loadLatestGithubAiReview(
      { id: 'github', provider: 'github', gitToken: 'secret' },
      github,
      resource,
      signal,
    );

    expect(listChanges).toHaveBeenCalledTimes(2);
    expect(result.context.workspace.revision).toBe(next);
    expect(result.context.workspace.push).toEqual({
      repositoryUrl: 'https://github.com/fork/project.git',
      branch: 'feature',
    });
    expect(result.complete).toBe(true);
    await expect(result.loadHeadFile?.('src/demo.ts')).resolves.toEqual({
      status: 'unknown',
    });
    expect(getCommitFile).toHaveBeenCalledWith(
      'fork/project',
      'src/demo.ts',
      next,
      signal,
    );
  });

  it('uses fully resolved Bitbucket diff endpoints but does not assume the patch stream is complete', async () => {
    const requestWithShortShas = {
      ...request,
      revision: {
        ...request.revision,
        head: head.slice(0, 12),
        base: base.slice(0, 12),
      },
    };
    const getPullRequest = vi.fn().mockResolvedValue(requestWithShortShas);
    const resolveCommitHash = vi
      .fn()
      .mockResolvedValueOnce(head)
      .mockResolvedValueOnce(base);
    const listChanges = vi.fn().mockResolvedValue([patch]);
    const getSourceText = vi.fn().mockResolvedValue('current content');
    const bitbucket = {
      getPullRequest,
      resolveCommitHash,
      listChanges,
      getSourceText,
    } as unknown as BitbucketAdapter;
    const result = await loadLatestBitbucketAiReview(
      {
        id: 'bb',
        provider: 'bitbucket',
        gitToken: 'secret',
        email: 'team@example.test',
        workspace: 'team',
      },
      bitbucket,
      resource,
      signal,
    );
    expect(result.complete).toBe(false);
    expect(resolveCommitHash).toHaveBeenCalledWith(
      'fork/project',
      head.slice(0, 12),
      signal,
    );
    expect(resolveCommitHash).toHaveBeenCalledWith(
      resource.repositoryId,
      base.slice(0, 12),
      signal,
    );
    expect(listChanges).toHaveBeenCalledWith(
      resource,
      { head, base, headRepository: 'fork/project' },
      signal,
    );
    await expect(result.loadHeadFile?.('src/demo.ts')).resolves.toEqual({
      status: 'found',
      text: 'current content',
    });
    expect(getSourceText).toHaveBeenCalledWith(
      'fork/project',
      'src/demo.ts',
      head,
      signal,
    );
  });
});
