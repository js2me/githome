import { afterEach, expect, it, vi } from 'vitest';
import { directGroupMember, listPushKeys, protectionFeatures } from './options';
import { listRules } from './rules';

const scope = {
  projectId: 77,
  connection: {
    id: 'one',
    gitToken: 'fixture',
    gitlabUrl: 'https://gitlab.example',
  },
};
const signal = new AbortController().signal;
function mock() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

it('reads the three licensed project features independently and tolerates older GitLab', async () => {
  const fetch = mock()
    .mockResolvedValueOnce(
      Response.json({
        data: {
          project: {
            owners: { available: true },
            members: { available: false },
            unprotect: { available: true },
          },
        },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        errors: [{ message: 'unknown field licensedFeatureAvailability' }],
      }),
    );
  await expect(protectionFeatures(scope, 'team/demo', signal)).resolves.toEqual(
    { owners: true, members: false, unprotect: true },
  );
  const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
  expect(body.variables).toEqual({ project: 'team/demo' });
  for (const name of [
    'CODE_OWNER_APPROVAL_REQUIRED',
    'UNPROTECTION_RESTRICTIONS',
    'PROTECTED_REFS_FOR_USERS',
  ])
    expect(body.query).toContain(name);
  await expect(protectionFeatures(scope, 'team/demo', signal)).resolves.toEqual(
    {},
  );
});

it('never maps an aborted feature check to an available feature', async () => {
  mock().mockRejectedValueOnce(new Error('offline'));
  await expect(
    protectionFeatures(scope, 'team/demo', AbortSignal.abort()),
  ).rejects.toThrow();
});

it('paginates active write-enabled deploy keys without returning key data', async () => {
  const key = {
    id: 1,
    title: '  Deploy  ',
    key: 'SSH-KEY',
    fingerprint: 'HASH',
    can_push: true,
    expires_at: null,
  };
  const fetch = mock()
    .mockResolvedValueOnce(
      Response.json(
        [
          key,
          { ...key, id: 2, can_push: false },
          { ...key, id: 3, expires_at: '2020-01-01' },
          { ...key, id: 4, expires_at: 'not-a-date' },
          { ...key, id: 5, usage_type: 'signing' },
          { ...key, id: 6, can_push: 'true' },
        ],
        { headers: { 'X-Next-Page': '2' } },
      ),
    )
    .mockResolvedValueOnce(Response.json([{ ...key, id: 7 }]));
  await expect(listPushKeys(scope, signal)).resolves.toEqual([
    { id: 1, title: 'Deploy' },
    { id: 7, title: 'Deploy' },
  ]);
  expect(fetch.mock.calls[1][0]).toContain('/projects/77/deploy_keys?');
  expect(fetch.mock.calls[1][0]).toContain('page=2');
  expect(fetch.mock.calls[0][1]?.cache).toBe('no-store');
});

it('keeps inherited rules distinct from local rules with the same name', async () => {
  const items = [
    { name: 'stable', id: 5, inherited: true },
    { name: 'stable', id: 8, inherited: false },
  ];
  mock().mockResolvedValueOnce(Response.json(items));
  await expect(listRules(scope, signal)).resolves.toEqual(items);
});

it('checks only direct group membership and refuses unavailable or blocked memberships', async () => {
  const fetch = mock()
    .mockResolvedValueOnce(
      Response.json({ id: 1, access_level: 40, state: 'active' }),
    )
    .mockResolvedValueOnce(
      Response.json({ id: 1, access_level: 40, state: 'blocked' }),
    )
    .mockResolvedValueOnce(Response.json({ id: 77, access_level: 40 }))
    .mockResolvedValueOnce(new Response('', { status: 404 }))
    .mockResolvedValueOnce(new Response('', { status: 403 }));
  await expect(directGroupMember(scope, 9, 1, signal)).resolves.toBe(true);
  expect(fetch.mock.calls[0][0]).toContain('/groups/9/members/1');
  for (let i = 0; i < 4; i++)
    await expect(directGroupMember(scope, 9, 1, signal)).resolves.toBe(false);
});
