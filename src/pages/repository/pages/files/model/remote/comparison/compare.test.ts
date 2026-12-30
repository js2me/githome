import { createMemoryHistory } from 'mobx-location-history';
import { afterEach, expect, it, vi } from 'vitest';
import { FileTabQueues } from '@/features/workspace-navigation/model/tabs/file-tab-queues';
import type { FilesPageVM } from '../../vm';
import { RepositoryOperations } from '../operations';
import { compareFiles } from './compare';

const account = {
  id: 'comparison',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
};
const from = 'a'.repeat(40);
const to = 'b'.repeat(40);
const base = 'c'.repeat(40);
const signal = new AbortController().signal;
const diff = '@@ -1 +1 @@\n-old\n+new\n';
const fixture = {
  commits: [],
  diffs: [
    {
      old_path: 'old',
      new_path: 'new',
      diff,
      new_file: false,
      deleted_file: false,
      renamed_file: true,
    },
  ],
};
const mockRequests = () => {
  const request = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', request);
  return request;
};
afterEach(() => vi.unstubAllGlobals());

it('pins both commits before comparing moving branches and loads renamed files and images by SHA', async () => {
  const request = mockRequests()
    .mockResolvedValueOnce(Response.json({ id: from }))
    .mockResolvedValueOnce(Response.json({ id: to }))
    .mockResolvedValueOnce(Response.json({ ...fixture, commit: { id: to } }))
    .mockResolvedValueOnce(Response.json({ id: base }))
    .mockResolvedValueOnce(new Response('whole old file'))
    .mockResolvedValueOnce(new Response('whole new file'))
    .mockResolvedValueOnce(new Response('old image'));
  const result = await compareFiles(
    account,
    42,
    'main',
    'feature/test',
    false,
    signal,
  );
  expect(result).toMatchObject({ ...fixture, baseRef: base, headRef: to });
  expect(await result.loadFileContent!('old/a#.txt', base)).toBe(
    'whole old file',
  );
  expect(await result.loadFileContent!('new/a?.txt', to)).toBe(
    'whole new file',
  );
  const blob = await result.loadFileImage!('old/i.png', base, signal);
  expect(blob.type).toBe('image/png');
  const urls = request.mock.calls.map(
    ([url]) => new URL(String(url), account.gitlabUrl),
  );
  expect(urls[0].pathname).toContain('/projects/42/repository/commits/main');
  expect(urls[1].pathname).toContain('/commits/feature%2Ftest');
  expect(Object.fromEntries(urls[2].searchParams)).toEqual({
    from,
    to,
    straight: 'false',
  });
  expect(urls[3].pathname).toContain('/projects/42/repository/merge_base');
  expect(urls[3].searchParams.getAll('refs[]')).toEqual([from, to]);
  for (const [, options] of request.mock.calls.slice(0, 4))
    expect(options?.cache).toBe('no-store');
  expect(urls[4].href).toContain(`/files/old%2Fa%23.txt/raw?ref=${base}`);
  expect(urls[5].href).toContain(`/files/new%2Fa%3F.txt/raw?ref=${to}`);
  expect(urls[6].href).toContain(`/files/old%2Fi.png/raw?ref=${base}&lfs=true`);
  await expect(result.loadFileContent!('old/a#.txt', from)).rejects.toThrow();
  await expect(
    result.loadFileContent!('new/a?.txt', 'feature/test'),
  ).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(7);
});

it('keeps the correct project for each side of a fork comparison with the same ref name', async () => {
  const request = mockRequests()
    .mockResolvedValueOnce(Response.json({ id: from }))
    .mockResolvedValueOnce(Response.json({ id: to }))
    .mockResolvedValueOnce(Response.json({ ...fixture, commit: { id: to } }))
    .mockResolvedValueOnce(new Response('original'))
    .mockResolvedValueOnce(new Response('fork'));
  const result = await compareFiles(account, 42, 'main', 'main', true, signal, {
    from: { id: 42, fullPath: 'team/original' },
    to: { id: 50, fullPath: 'user/fork' },
  });
  expect(await result.loadFileContent!('old', from)).toBe('original');
  expect(await result.loadFileContent!('new', to)).toBe('fork');
  const urls = request.mock.calls.map(
    ([url]) => new URL(String(url), account.gitlabUrl),
  );
  expect(
    urls.map((url) => url.pathname.split('/projects/')[1].split('/')[0]),
  ).toEqual(['42', '50', '50', '42', '50']);
  expect(Object.fromEntries(urls[2].searchParams)).toEqual({
    from,
    to,
    straight: 'true',
    from_project_id: '42',
  });
  expect(result.patch).toMatchObject({ from, to, fromProjectId: 42 });
  expect(
    result.openFileHref!({ ...fixture.diffs[0], deleted_file: true }),
  ).toBe(`/repository/42/files?account=comparison&commit=${from}&file=old`);
  expect(result.openFileHref!(fixture.diffs[0])).toBe(
    `/repository/50/files?account=comparison&commit=${to}&file=new`,
  );
});

it('uses both exact endpoints for a straight comparison, including full SHA-256 revisions', async () => {
  const request = mockRequests().mockResolvedValueOnce(Response.json(fixture));
  const target = 'd'.repeat(64);
  const result = await compareFiles(account, 42, from, target, true, signal);
  expect(result).toMatchObject({ baseRef: from, headRef: target });
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0][0]).toContain(
    `/compare?from=${from}&to=${target}&straight=true`,
  );
});

it('keeps the patch without inventing a base when merge_base is unavailable', async () => {
  const request = mockRequests()
    .mockResolvedValueOnce(Response.json(fixture))
    .mockResolvedValueOnce(new Response(null, { status: 403 }));
  const result = await compareFiles(account, 42, from, to, false, signal);
  expect(result.diffs[0].diff).toBe(diff);
  expect(result.headRef).toBe(to);
  expect(result.baseRef).toBeUndefined();
  await expect(result.loadFileContent!('old', from)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(2);
});

it('falls back to a diff-only comparison for unresolved refs and does not infer a head from the commit list', async () => {
  const request = mockRequests()
    .mockResolvedValueOnce(Response.json({ id: 'short' }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(
      Response.json({ ...fixture, commits: [{ id: to }] }),
    );
  const result = await compareFiles(account, 42, 'main', 'next', false, signal);
  expect(request.mock.calls[2][0]).toContain(
    '/compare?from=main&to=next&straight=false',
  );
  expect(result.headRef).toBeUndefined();
  expect(result.baseRef).toBeUndefined();
  expect(result.diffs[0].diff).toBe(diff);
  await expect(result.loadFileContent!('new', to)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(3);
});

it('disables file loads if GitLab reports a different compared head', async () => {
  const request = mockRequests().mockResolvedValueOnce(
    Response.json({ ...fixture, commit: { id: base } }),
  );
  const result = await compareFiles(account, 42, from, to, true, signal);
  expect(result.headRef).toBeUndefined();
  expect(result.baseRef).toBeUndefined();
  await expect(result.loadFileImage!('a.png', to, signal)).rejects.toThrow();
  expect(request).toHaveBeenCalledOnce();
});

it('resolves the common ancestor by the reported head if its branch lookup is unavailable', async () => {
  const request = mockRequests()
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ ...fixture, commit: { id: to } }))
    .mockResolvedValueOnce(Response.json({ id: base }));
  const result = await compareFiles(account, 42, from, 'branch', false, signal);
  expect(result.headRef).toBe(to);
  expect(result.baseRef).toBe(base);
  expect(request).toHaveBeenCalledTimes(3);
  const url = new URL(String(request.mock.calls[2][0]), account.gitlabUrl);
  expect(url.pathname).toContain('/merge_base');
  expect(url.searchParams.getAll('refs[]')).toEqual([from, to]);
});

it('cancels image reads without cancelling the other side of the comparison', async () => {
  const request = mockRequests()
    .mockResolvedValueOnce(Response.json(fixture))
    .mockResolvedValueOnce(new Response('image'));
  const result = await compareFiles(account, 42, from, to, true, signal);
  const view = new AbortController();
  view.abort();
  await expect(
    result.loadFileImage!('old.png', from, view.signal),
  ).rejects.toMatchObject({ name: 'AbortError' });
  const blob = await result.loadFileImage!('new.png', to, signal);
  expect(await blob.text()).toBe('image');
  expect(request).toHaveBeenCalledTimes(2);
});

it('cancels stale comparisons and pending file reads when the user changes revisions or closes the dialog', async () => {
  const pending = Promise.withResolvers<Response>();
  const read = Promise.withResolvers<Response>();
  const request = mockRequests()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(Response.json(fixture))
    .mockReturnValueOnce(read.promise);
  const unmount = new AbortController();
  const operations = new RepositoryOperations({
    connection: account,
    projectId: 42,
    globals: {
      history: createMemoryHistory(),
      navigation: { files: { queues: new FileTabQueues() } },
      stores: { navTree: { items: [] }, settings: { connections: [account] } },
    },
    unmountSignal: unmount.signal,
  } as unknown as FilesPageVM);
  operations.open('compare');
  const previous = operations.compare(from, to, true);
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  operations.clearComparison();
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await operations.compare(base, from, true);
  pending.resolve(Response.json({ ...fixture, diffs: [] }));
  await previous;
  expect(operations.comparison).toMatchObject({
    ...fixture,
    baseRef: base,
    headRef: from,
  });
  const result = operations.comparison!;
  const text = result.loadFileContent!('pending.txt', from);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  operations.close();
  read.resolve(new Response('late content'));
  await expect(text).rejects.toMatchObject({ name: 'AbortError' });
  await expect(
    result.loadFileImage!('a.png', from, signal),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(request).toHaveBeenCalledTimes(3);
  expect(operations.comparison).toBeUndefined();
  unmount.abort();
});
