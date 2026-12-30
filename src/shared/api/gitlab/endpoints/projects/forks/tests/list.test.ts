import { afterEach, expect, it, vi } from 'vitest';
import { createFork } from '../create';
import { forkDefault } from '../defaults';
import { listForks } from '../list';
import { fixture, project, scope, signal, upstream } from './fixture';

afterEach(() => vi.unstubAllGlobals());
const options = {
  search: '  team/review  ',
  filter: 'membership',
  order: 'name',
} as const;
function pages(...responses: Response[]) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
    responses.shift(),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
it('preserves filters between pages and rejects repeats', async () => {
  const first = Response.json([upstream], { headers: { 'X-Next-Page': '2' } });
  const fetch = pages(first, Response.json([upstream]));
  const result = await listForks(scope, options, signal);
  expect(result.more).toBe(true);
  await expect(
    listForks(scope, options, signal, 2, result.items),
  ).rejects.toThrow();
  const [url, request] = fetch.mock.calls[1];
  const params = new URL(url, 'https://git.example').searchParams;
  expect(Object.fromEntries(params)).toEqual({
    page: '2',
    per_page: '20',
    membership: 'true',
    search: 'team/review',
    order_by: 'name',
    sort: 'asc',
  });
  expect(request?.cache).toBe('no-store');
});
it.each([
  [null],
  [project],
  [{ ...upstream, id: -1 }],
  [{ ...upstream, path_with_namespace: '../repo' }],
])('rejects invalid children (%j)', async (row) => {
  pages(Response.json([row]));
  await expect(listForks(scope, options, signal)).rejects.toThrow();
});
it('resolves the effective GitLab target and disregards stale upstream identifiers', async () => {
  const { state, writes } = fixture();
  const info = { ...project, forked_from_project: upstream };
  const read = () => forkDefault(scope.connection, info, signal);
  expect(await read()).toBe(8);
  state.self = true;
  expect(await read()).toBe(7);
  state.self = false;
  state.sourceId = 9;
  expect(await read()).toBe(7);
  state.sourceId = 8;
  state.fullPath = 'moved/demo';
  expect(await read()).toBe(7);
  expect(writes).toHaveLength(0);
});
it.each(['denied', 'pending', 'badBranch', 'wrongBranch', 'moved', 'valid'])(
  'preflights fork creation (%s)',
  async (reason) => {
    const { state, writes } = fixture();
    if (reason === 'denied') state.allowed = false;
    if (reason === 'pending') state.pending = true;
    if (reason === 'wrongBranch') state.validBranch = false;
    if (reason === 'moved') state.fullPath = 'renamed/demo';
    const body = {
      name: 'Demo',
      path: 'demo',
      branches: reason === 'badBranch' ? '../main' : 'feature/demo',
      mr_default_target_self: false,
    };
    const result = createFork(
      scope.connection,
      {
        ...project,
        kind: 'projects',
        fullPath: scope.fullPath,
        pending: false,
        description: '',
      },
      body,
      undefined,
      signal,
    );
    if (reason === 'valid') {
      expect((await result).id).toBe(10);
      expect(writes[0]).toMatchObject({
        method: 'POST',
        path: '/projects/7/fork',
        body,
      });
    } else {
      await expect(result).rejects.toThrow();
      expect(writes).toHaveLength(0);
    }
  },
);
