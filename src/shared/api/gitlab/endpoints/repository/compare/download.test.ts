import { afterEach, expect, it, vi } from 'vitest';
import { downloadPatch, type PatchSource, patchAddress } from './download';

const connection = {
  id: 'private',
  gitlabUrl: 'https://gitlab.test/sub/',
  gitToken: 'fixture-token',
};
const projectPath = 'team/sub/project';
const from = 'a'.repeat(40);
const to = 'b'.repeat(64);
const mr = { kind: 'mr', iid: 3, projectId: 20, revision: to } as const;
const source = { connection, projectPath, target: mr } satisfies PatchSource;
const signal = new AbortController().signal;
const diff = 'diff --git a/a.txt b/b.txt\n@@ -1 +1 @@\n-old\n+new\n';
const patch = `From ${to} Mon Sep 17 00:00:00 2001\nSubject: [PATCH] Test\n\n${diff}`;
afterEach(() => vi.unstubAllGlobals());

it.each(['diff', 'patch'] as const)(
  'exports an immutable commit as %s',
  async (format) => {
    const target = { kind: 'commit', sha: to } as const;
    const body = format === 'patch' ? patch : diff;
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(body));
    vi.stubGlobal('fetch', request);
    const file = await downloadPatch({ ...source, target }, format, signal);
    expect(file.name).toBe(`bbbbbbbb.${format}`);
    expect(await file.blob.text()).toBe(body);
    expect(
      String(request.mock.calls[0][0]).endsWith(
        `/sub/team/sub/project/-/commit/${to}.${format}`,
      ),
    ).toBe(true);
    expect(request.mock.calls[0][1]).toMatchObject({
      redirect: 'error',
      credentials: 'omit',
    });
    expect(
      patchAddress({ ...source, target: { ...target, sha: 'main' } }, format),
    ).toBeUndefined();
  },
);

it('preserves raw bytes and sends the token only in a header with redirects disabled', async () => {
  const contents = new Blob([diff, new Uint8Array([255, 0, 1, 2])]);
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response(contents));
  vi.stubGlobal('fetch', fetch);
  const file = await downloadPatch(source, 'diff', signal);
  expect(file.name).toBe('mr-3.diff');
  expect(await file.blob.arrayBuffer()).toEqual(await contents.arrayBuffer());
  const [url, options] = fetch.mock.calls[0];
  expect(String(url)).toMatch(
    /\/sub\/api\/v4\/projects\/20\/merge_requests\/3\/raw_diffs$/,
  );
  expect(String(url)).not.toContain(connection.gitToken);
  expect(options).toMatchObject({
    headers: { 'PRIVATE-TOKEN': connection.gitToken },
    redirect: 'error',
    cache: 'no-store',
  });
});

it('uses the commit-preserving route for a historical comparison and a safe fallback URL', async () => {
  const target = { ...mr, version: 18, from };
  const path = `/sub/team/sub/project/-/merge_requests/3/diffs.patch?diff_id=18&start_sha=${from}`;
  const address = patchAddress({ ...source, target }, 'patch');
  expect(address?.rest).toBeUndefined();
  expect(address?.url).toBe(`https://gitlab.test${path}`);
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(new Response(patch));
  vi.stubGlobal('fetch', fetch);
  const file = await downloadPatch({ ...source, target }, 'patch', signal);
  expect(file.name).toBe('mr-3-from-aaaaaaaa-v18.patch');
  expect(await file.blob.text()).toBe(patch);
  expect(String(fetch.mock.calls[0][0]).endsWith(path)).toBe(true);
  expect(fetch.mock.calls[0][1]).toMatchObject({
    headers: { 'PRIVATE-TOKEN': connection.gitToken },
    credentials: 'omit',
    redirect: 'error',
  });
});

it.each([true, false])(
  'exports both branch tips with straight=%s',
  (straight) => {
    const target = { kind: 'compare', from, to, straight } as const;
    const location = patchAddress({ ...source, target }, 'diff');
    expect(location?.url).toBe(
      `https://gitlab.test/sub/team/sub/project/-/compare/${from}${straight ? '..' : '...'}${to}?format=diff`,
    );
    expect(
      patchAddress({ ...source, target: { ...target, from: 'main' } }, 'patch'),
    ).toBeUndefined();
  },
);

it.each([
  '//gitlab.test/e',
  'a/../e',
  'x/%2e%2e/e',
  'a?next=b/c',
  'a/b#c',
  'a\\b/c',
])('skips unsafe project path %s', (path) => {
  expect(
    patchAddress({ ...source, projectPath: path }, 'patch'),
  ).toBeUndefined();
});

it.each([
  'https://user:key@gitlab.test',
  'https://gitlab.test?key=test',
  'https://gitlab.test/#fragment',
])('skips a credential-bearing or malformed account URL %s', (gitlabUrl) => {
  expect(
    patchAddress(
      { ...source, connection: { ...connection, gitlabUrl } },
      'diff',
    ),
  ).toBeUndefined();
});

it.each([
  ['', 200],
  ['<p>sign in</p>', 200],
  [diff, 206],
  [patch, 200],
  [diff, 401],
] as const)(
  'rejects invalid or incomplete raw diffs (%#)',
  async (content, status) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(content, { status })),
    );
    await expect(downloadPatch(source, 'diff', signal)).rejects.toThrow();
  },
);

it('does not start a download for a disposed comparison', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(
    downloadPatch(source, 'patch', AbortSignal.abort()),
  ).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
