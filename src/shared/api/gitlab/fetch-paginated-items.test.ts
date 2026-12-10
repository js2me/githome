import { afterEach, expect, it, vi } from 'vitest';
import { fetchPaginatedItemsByKey } from './fetch-paginated-items';

afterEach(() => vi.unstubAllGlobals());

it('loads later pages of branches keyed by name, preserving search and metadata', async () => {
  const first = { name: 'feature/ui', protected: false, default: false };
  const second = { name: 'release/ui', protected: true, default: true };
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(
      Response.json([first], { headers: { 'X-Next-Page': '2' } }),
    )
    .mockResolvedValueOnce(Response.json([first, second]));
  vi.stubGlobal('fetch', fetch);

  const branches = await fetchPaginatedItemsByKey(
    (branch: typeof first) => branch.name,
    { id: 'test', gitlabUrl: 'https://gitlab.test', gitToken: 'fixture' },
    '/projects/20/repository/branches',
    { search: 'ui' },
  );

  expect(branches).toEqual([first, second]);
  expect(
    fetch.mock.calls.map(([input]) => {
      const url = new URL(String(input), 'https://app.test');
      return [url.searchParams.get('page'), url.searchParams.get('search')];
    }),
  ).toEqual([
    ['1', 'ui'],
    ['2', 'ui'],
  ]);
});
