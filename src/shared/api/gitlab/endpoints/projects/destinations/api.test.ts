import { afterEach, expect, it, vi } from 'vitest';
import { manageResource, type Resource } from '../management';
import { findDestinations, verifyDestination } from './api';

const connection = {
  id: 'a',
  provider: 'gitlab',
  gitlabUrl: 'https://git.test',
  gitToken: 'test',
} as const;
const signal = new AbortController().signal;
const group: Resource = {
  id: 14,
  kind: 'groups',
  fullPath: 'team/demo',
  path: 'demo',
  parent_id: 8,
  name: 'Demo',
  description: '',
  visibility: 'private',
  pending: false,
};
const source = { id: 14, full_path: 'team/demo', parent_id: 8 };
const target = { id: 22, full_path: 'company/new', kind: 'group' } as const;
const user = { id: 13, full_path: 'alex', kind: 'user' } as const;
const project = { id: 77, kind: 'projects' } as const;
function replies(...data: (unknown | Response)[]) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    const value = data.shift();
    if (value === undefined) throw new Error('Unexpected API request');
    return value instanceof Response ? value : Response.json(value);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

it('uses transfer locations and keeps only matching ancestors for a nested path', async () => {
  const fetch = replies(
    Response.json([{ ...target, id: 20, full_path: 'other/new' }], {
      headers: { 'X-Next-Page': '2' },
    }),
    [target],
  );
  const search = (page: number) =>
    findDestinations(connection, true, group, 'company/new', signal, page);
  expect(await search(1)).toEqual({ items: [], more: true });
  expect(await search(2)).toEqual({ items: [target], more: false });
  for (const [index, [url]] of fetch.mock.calls.entries()) {
    expect(url).toContain('/groups/14/transfer_locations?search=new');
    expect(url).toContain(`page=${index + 1}`);
  }
});
it('includes a personal namespace but not unrelated groups for a project transfer', async () => {
  const fetch = replies([], [user, target], user);
  expect(
    (await findDestinations(connection, false, project, 'alex', signal)).items,
  ).toEqual([user]);
  await verifyDestination(connection, user.id, user, signal, project);
  expect(
    fetch.mock.calls.map(([url]) => url.split('/api/v4')[1].split('?')[0]),
  ).toEqual([
    '/projects/77/transfer_locations',
    '/namespaces',
    '/namespaces/13',
  ]);
});
it.each([404, 405, 501])(
  'supports a missing transfer locations endpoint (%i)',
  async (status) => {
    const unavailable = () => new Response(null, { status });
    const fetch = replies(unavailable(), [target], target, unavailable());
    expect(
      (await findDestinations(connection, true, group, 'new', signal)).items,
    ).toEqual([target]);
    expect(fetch.mock.calls[1][0]).toContain('/groups?search=new');
    await verifyDestination(connection, 22, target, signal, group);
    expect(fetch.mock.calls[2][1].cache).toBe('no-store');
  },
);
it('does not fall back to generic search when the transfer endpoint denies access', async () => {
  const fetch = replies(new Response(null, { status: 403 }));
  await expect(
    findDestinations(connection, true, group, 'new', signal),
  ).rejects.toMatchObject({ status: 403 });
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('resolves a numeric ID before displaying its full path', async () => {
  const fetch = replies(target, { ...target, id: 23 });
  expect(
    (await findDestinations(connection, true, undefined, '#22', signal)).items,
  ).toEqual([target]);
  expect(fetch.mock.calls[0][0]).toContain('/groups/22?with_projects=false');
  await expect(
    findDestinations(connection, true, undefined, '22', signal),
  ).rejects.toMatchObject({ key: 'management.destinationChanged' });
});
it.each([
  { id: 40 },
  { full_path: 'new/root' },
  { archived: true },
  { marked_for_deletion_at: '2027-02-13' },
])(
  'blocks creation, fork and transfer if the destination changed (%o)',
  async (changes) => {
    const stale = { ...target, ...changes };
    const fetch = replies(stale, stale, stale, source, stale);
    for (const operation of [
      'createProject',
      'createGroup',
      'fork',
      'transfer',
    ] as const) {
      const resource =
        operation === 'fork'
          ? ({ ...group, kind: 'projects' } as const)
          : operation === 'transfer'
            ? group
            : undefined;
      const key =
        operation === 'transfer'
          ? 'group_id'
          : operation === 'createGroup'
            ? 'parent_id'
            : 'namespace_id';
      await expect(
        manageResource(
          connection,
          resource,
          operation,
          { [key]: 22 },
          group.fullPath,
          signal,
          target,
        ),
      ).rejects.toMatchObject({ key: 'management.destinationChanged' });
    }
    expect(
      fetch.mock.calls.every(
        ([, init]) => !init.method || init.method === 'GET',
      ),
    ).toBe(true);
  },
);
it('rejects a destination which disappeared from permitted transfer locations', async () => {
  const fetch = replies(source, target, []);
  await expect(
    manageResource(
      connection,
      group,
      'transfer',
      { group_id: 22 },
      group.fullPath,
      signal,
      target,
    ),
  ).rejects.toMatchObject({ key: 'management.destinationChanged' });
  expect(fetch).toHaveBeenCalledTimes(3);
});
it('requires a parent only for direct group creation on GitLab.com', async () => {
  const fetch = replies(source);
  await expect(
    manageResource(
      { ...connection, gitlabUrl: 'https://GitLab.com/' },
      undefined,
      'createGroup',
      { name: 'demo' },
      '',
      signal,
    ),
  ).rejects.toMatchObject({ key: 'management.invalidId' });
  expect(fetch).not.toHaveBeenCalled();
  await manageResource(
    connection,
    undefined,
    'createGroup',
    { name: 'demo' },
    '',
    signal,
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('rejects implicit promotion, a missing parent and revoked top-level permissions', async () => {
  const access = (edit: boolean) => ({
    data: {
      subject: { id: 'gid://gitlab/Group/14', userPermissions: { edit } },
    },
  });
  const fetch = replies(
    source,
    { ...source, parent_id: null },
    source,
    access(false),
    { can_create_group: true },
    source,
    access(true),
    { can_create_group: false },
  );
  const request = (destination?: 'top') =>
    manageResource(
      connection,
      group,
      'transfer',
      {},
      group.fullPath,
      signal,
      destination,
    );
  await expect(request()).rejects.toThrow();
  await expect(request('top')).rejects.toThrow();
  for (let i = 0; i < 2; i++)
    await expect(request('top')).rejects.toMatchObject({
      key: 'management.unavailable',
    });
  expect(fetch.mock.calls.some(([url]) => url.endsWith('/transfer'))).toBe(
    false,
  );
});
