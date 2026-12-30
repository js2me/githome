import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fromGitLabLines } from './gitlab';
import { loadRequestedPatch } from './load';

const connection = {
  id: 'file-patch',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
};
const target = {
  projectId: 2,
  sourceProjectId: 3,
  projectPath: 'team/project',
  iid: 7,
  versionId: 17,
  base: 'a'.repeat(40),
  head: 'b'.repeat(40),
};
const change = {
  old_path: 'src/a#copy.ts',
  new_path: 'src/b & c.ts',
  new_file: false,
  deleted_file: false,
  renamed_file: true,
  collapsed: true,
  diff: '',
};
const patch = '@@ -1 +1 @@\n-before\n+after';
const signal = new AbortController().signal;
const fetchMock = vi.fn<typeof fetch>();
const url = (index = 0) =>
  new URL(String(fetchMock.mock.calls[index][0]), connection.gitlabUrl);
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

it('reads the matching MR version and exact pair of paths only', async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({
      merge_request_diff: { id: 17 },
      diff_files: [
        {
          ...change,
          old_path: 'unrelated.ts',
          collapsed: false,
          diff: `${patch}\n+wrong`,
        },
        { ...change, collapsed: false, diff: patch },
      ],
    }),
  );
  await expect(
    loadRequestedPatch(connection, target, change, signal),
  ).resolves.toEqual({ patch, local: false });
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(url().pathname).toMatch(
    /team\/project\/-\/merge_requests\/7\/diff_for_path\.json$/,
  );
  expect(Object.fromEntries(url().searchParams)).toMatchObject({
    old_path: change.old_path,
    new_path: change.new_path,
    diff_id: '17',
    w: '0',
  });
});

it('uses plain text and verified coordinates, preserving line prefixes and HTML literals', () => {
  const lines = [
    { type: 'match' },
    { type: 'old', text: '--before', old_line: 9 },
    {
      type: 'new',
      text: '++<tag>&amp;',
      rich_text: '<strong>bad</strong>',
      new_line: 7,
    },
    { type: null, text: ' context', old_line: 10, new_line: 8 },
    { type: 'match' },
    { type: 'new', text: '+end', new_line: 99 },
    { type: 'new-nonewline' },
  ];
  expect(fromGitLabLines(lines)).toBe(
    '@@ -9,2 +7,2 @@\n--before\n++<tag>&amp;\n context\n@@ -0,0 +99,1 @@\n+end\n\\ No newline at end of file',
  );
  expect(
    fromGitLabLines([
      { type: 'new', text: '+test', new_line: 5 },
      { type: 'new', text: '+lost', new_line: 7 },
    ]),
  ).toBeUndefined();
});

it('rejects a stale web diff and falls back to an immutable head in the target if the fork is gone', async () => {
  fetchMock
    .mockResolvedValueOnce(
      Response.json({
        merge_request_diff: { id: 17 },
        diff_files: [
          {
            ...change,
            collapsed: false,
            diff: patch,
            diff_refs: { head_sha: 'wrong', base_sha: target.base },
          },
        ],
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response('right head\n'));
  const result = await loadRequestedPatch(
    connection,
    target,
    { ...change, new_file: true, renamed_file: false },
    signal,
  );
  expect(result.local).toBe(true);
  expect(result.patch).toContain('+right head');
  for (const [index, id] of [
    [1, 3],
    [2, 2],
  ]) {
    expect(url(index).pathname).toContain(
      '/projects/' +
        id +
        '/repository/files/' +
        encodeURIComponent(change.new_path) +
        '/raw',
    );
    expect(url(index).searchParams.get('ref')).toBe(target.head);
  }
});

it('skips the MR endpoint for too_large and deleted files read the base', async () => {
  fetchMock.mockResolvedValueOnce(new Response('removed\n'));
  const result = await loadRequestedPatch(
    connection,
    target,
    { ...change, deleted_file: true, too_large: true },
    signal,
  );
  expect(result.patch).toContain('-removed');
  expect(url().searchParams.get('ref')).toBe(target.base);
  expect(fetchMock).toHaveBeenCalledOnce();
});

it('does not display content served for a different commit', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response('wrong\n', { headers: { 'X-Gitlab-Commit-Id': target.base } }),
  );
  await expect(
    loadRequestedPatch(
      connection,
      target,
      { ...change, new_file: true, too_large: true },
      signal,
    ),
  ).rejects.toMatchObject({ key: 'reviewPatch.changed' });
});

it('avoids requests for submodules, images, moving refs and cancelled pages', async () => {
  for (const file of [
    { b_mode: '160000' },
    { old_path: 'before.png' },
    { new_path: '../outside' },
  ])
    await expect(
      loadRequestedPatch(connection, target, { ...change, ...file }, signal),
    ).rejects.toMatchObject({ key: 'reviewPatch.unsupported' });
  await expect(
    loadRequestedPatch(connection, { ...target, head: 'main' }, change, signal),
  ).rejects.toMatchObject({ key: 'reviewPatch.unsupported' });
  await expect(
    loadRequestedPatch(connection, target, change, AbortSignal.abort()),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(fetchMock).not.toHaveBeenCalled();
});
