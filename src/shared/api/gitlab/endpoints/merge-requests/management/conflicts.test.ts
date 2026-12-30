import { afterEach, expect, it, vi } from 'vitest';
import { readConflicts, resolveConflicts } from './conflicts';
import { applyMergedCommit } from './merged-commit';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'test',
};
const target = {
  connection,
  projectPath: 'group/project',
  iid: 4,
  signal: new AbortController().signal,
};
const contents = '<<<<<<< HEAD\r\na\r\n=======\r\nb\r\n>>>>>>> main\r\n';
const page = (
  name: string,
  more = false,
  sha = 'original',
  content: string | null = contents,
) =>
  Response.json({
    data: {
      project: {
        mergeRequest: {
          diffHeadSha: sha,
          conflictFiles: {
            nodes: [{ ourPath: name, theirPath: name, content }],
            pageInfo: { endCursor: more ? 'next' : null, hasNextPage: more },
          },
        },
      },
    },
  });
afterEach(() => vi.unstubAllGlobals());

it('reads all pages, rechecks contents, preserves CRLF and resolves every file together', async () => {
  const fetch = vi.fn();
  for (let i = 0; i < 2; i++)
    fetch
      .mockResolvedValueOnce(page('a', true))
      .mockResolvedValueOnce(page('b'));
  fetch.mockResolvedValueOnce(
    Response.json({
      data: {
        mergeRequestResolveConflicts: {
          mergeRequest: { id: 'ok' },
          errors: [],
        },
      },
    }),
  );
  vi.stubGlobal('fetch', fetch);
  const snapshot = await readConflicts(target);
  await resolveConflicts(target, snapshot, ['a\n', 'b\n'], 'Resolution');
  expect(JSON.parse(fetch.mock.calls[1][1].body).variables.after).toBe('next');
  expect(JSON.parse(fetch.mock.calls[4][1].body).variables.input).toEqual({
    projectPath: 'group/project',
    iid: '4',
    commitMessage: 'Resolution',
    files: [
      { ourPath: 'a', theirPath: 'a', content: 'a\r\n' },
      { ourPath: 'b', theirPath: 'b', content: 'b\r\n' },
    ],
  });
});

it('keeps the original separators of surviving lines when conflict markers have different endings', async () => {
  const text =
    'first\r\n<<<<<<< ours\nkeep\r\n=======\nskip\n>>>>>>> theirs\nlast\n';
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(page('a', false, 'original', text))
    .mockResolvedValueOnce(page('a', false, 'original', text))
    .mockResolvedValueOnce(
      Response.json({
        data: {
          mergeRequestResolveConflicts: {
            mergeRequest: { id: 'ok' },
            errors: [],
          },
        },
      }),
    );
  vi.stubGlobal('fetch', fetch);
  await resolveConflicts(target, await readConflicts(target), [
    'first\nkeep\nlast\n',
  ]);
  expect(
    JSON.parse(fetch.mock.calls[2][1].body).variables.input.files[0].content,
  ).toBe('first\r\nkeep\r\nlast\n');
});

it('does not write stale, binary or unresolved contents', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(page('a'))
    .mockResolvedValueOnce(page('a', false, 'changed'))
    .mockResolvedValueOnce(page('a', false, 'original', null));
  vi.stubGlobal('fetch', fetch);
  const snapshot = await readConflicts(target);
  await expect(
    resolveConflicts(target, snapshot, [contents]),
  ).rejects.toThrow();
  await expect(resolveConflicts(target, snapshot, ['a'])).rejects.toThrow();
  await expect(readConflicts(target)).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(
    fetch.mock.calls.every(([, init]) =>
      JSON.parse(init.body).query.startsWith('query '),
    ),
  ).toBe(true);
});

it.each(['revert', 'cherry_pick'] as const)(
  'applies %s to the squash commit in the target project',
  async (action) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ id: 'created' }));
    vi.stubGlobal('fetch', fetch);
    const mr = {
      id: 8,
      iid: 4,
      state: 'merged',
      title: 'MR',
      updated_at: '',
      web_url: '',
      source_branch: 'feat',
      target_branch: 'main',
      squash_commit_sha: 'a'.repeat(40),
      merge_commit_sha: 'b'.repeat(40),
    };
    await applyMergedCommit(
      connection,
      10,
      mr,
      action,
      'release/1',
      'Backport',
    );
    expect(fetch.mock.calls[0][0]).toContain(
      `/projects/10/repository/commits/${mr.squash_commit_sha}/${action}`,
    );
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(
      action === 'revert'
        ? { branch: 'release/1' }
        : { branch: 'release/1', message: 'Backport' },
    );
  },
);
