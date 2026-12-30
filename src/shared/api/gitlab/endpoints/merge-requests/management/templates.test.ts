import { afterEach, expect, it, vi } from 'vitest';
import { listTemplates, readTemplate } from './templates';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'fixture',
};
afterEach(() => vi.unstubAllGlobals());

it('paginates template names and loads the encoded GitLab key on the target', async () => {
  const signal = new AbortController().signal;
  const item = { key: 'Bug + hotfix', name: 'Bug' };
  const other = { ...item, source_template_project_id: 42 };
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(
      Response.json([item], { headers: { 'X-Next-Page': '2' } }),
    )
    .mockResolvedValueOnce(Response.json([other]))
    .mockResolvedValueOnce(Response.json({ content: 'Version one\n' }))
    .mockResolvedValueOnce(Response.json({ content: 'Version two' }));
  vi.stubGlobal('fetch', fetch);
  const templates = await listTemplates(connection, 99, signal);
  expect(templates).toEqual([item, other]);
  expect(await readTemplate(connection, 99, templates[0], signal)).toBe(
    'Version one\n',
  );
  expect(await readTemplate(connection, 99, templates[1], signal)).toBe(
    'Version two',
  );
  const suffixes = fetch.mock.calls.map(
    ([url]) => String(url).split('/projects/99/templates/merge_requests')[1],
  );
  expect(suffixes).toEqual([
    '?per_page=100&page=1',
    '?per_page=100&page=2',
    '/Bug%20%2B%20hotfix',
    '/Bug%20%2B%20hotfix?source_template_project_id=42',
  ]);
  for (const [, options] of fetch.mock.calls)
    expect(options).toMatchObject({ cache: 'no-store', signal });
});

it('rejects malformed content and never follows relative template names', async () => {
  const signal = new AbortController().signal;
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ name: 'Broken' }));
  vi.stubGlobal('fetch', fetch);
  for (const key of ['Broken', '.', '..'])
    await expect(
      readTemplate(connection, 1, { name: key, key }, signal),
    ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
});
