import { afterEach, expect, it, vi } from 'vitest';
import { group, invitee, link, permissions, project, setup } from './fixture';
import { changeSharing, findGroups, readSharing } from './groups';
import { candidate } from './target';

afterEach(() => vi.unstubAllGlobals());
const grant = () => ({
  type: 'grant' as const,
  group: candidate(invitee),
  level: 30,
  expires: '2036-03-10',
});
const created = {
  id: 19,
  project_id: 17,
  group_id: 13,
  group_access: 30,
  expires_at: '2036-03-10',
};
const projectScope = { projectId: 17 };
const groupScope = { groupId: 8 };

it('uses the current project’s eligible group list and verifies the granted role and expiry', async () => {
  const { connection, signal, fetch, write, reads } = setup();
  reads['/projects/17/share_locations'] = [
    invitee,
    group,
    { id: 9, name: 'Design', full_path: 'web/design' },
  ];
  const info = await readSharing(connection, projectScope, signal);
  expect(info.links).toEqual([
    {
      id: 9,
      name: 'Design',
      path: 'web/design',
      level: 20,
      expires: '2036-05-10',
    },
  ]);
  expect(await findGroups(connection, info, 'support', signal)).toEqual([
    candidate(invitee),
  ]);
  write.mockReturnValueOnce(Response.json(created, { status: 201 }));
  await changeSharing(connection, info, grant(), signal);
  expect(write).toHaveBeenCalledOnce();
  const [url, options] = fetch.mock.calls.at(-1)!;
  expect(url).toMatch(/\/projects\/17\/share$/);
  expect(options.method).toBe('POST');
  expect(JSON.parse(String(options.body))).toEqual({
    group_id: 13,
    group_access: 30,
    expires_at: '2036-03-10',
  });
  for (const [, params] of fetch.mock.calls)
    expect(params.cache).toBe('no-store');
});

it('invites a group to a group with a plan-dependent minimal role and no date', async () => {
  const { connection, signal, fetch, write } = setup();
  const info = await readSharing(connection, groupScope, signal);
  expect(await findGroups(connection, info, 'sup', signal)).toEqual([
    candidate(invitee),
  ]);
  expect(fetch.mock.calls.at(-1)?.[0]).toContain('min_access_level=10');
  write.mockReturnValueOnce(
    Response.json({
      ...group,
      shared_with_groups: [
        link,
        {
          group_id: 13,
          group_name: 'Support',
          group_full_path: 'platform/support',
          group_access_level: 5,
          expires_at: null,
        },
      ],
    }),
  );
  await changeSharing(
    connection,
    info,
    { ...grant(), level: 5, expires: '' },
    signal,
  );
  const [url, options] = fetch.mock.calls.at(-1)!;
  expect(url).toMatch(/\/groups\/8\/share$/);
  expect(JSON.parse(String(options.body))).toEqual({
    group_id: 13,
    group_access: 5,
  });
});

it.each([
  [projectScope, '/projects/17/share/9'],
  [groupScope, '/groups/8/share/9'],
] as const)(
  'revokes only an unchanged direct share %o',
  async (scope, path) => {
    const { connection, signal, fetch } = setup();
    const info = await readSharing(connection, scope, signal);
    await changeSharing(
      connection,
      info,
      { type: 'revoke', group: info.links[0] },
      signal,
    );
    const [url, options] = fetch.mock.calls.at(-1)!;
    expect(url.endsWith(path)).toBe(true);
    expect(options.method).toBe('DELETE');
  },
);

it.each([
  { group_id: 15 },
  { group_access_level: 40 },
  { group_full_path: 'private/group' },
  { expires_at: null },
  { member_role_id: 44 },
])('blocks revocation when a link changed %o', async (patch) => {
  const { connection, signal, reads, write } = setup();
  const info = await readSharing(connection, projectScope, signal);
  reads['/projects/17'] = {
    ...project,
    shared_with_groups: [{ ...link, ...patch }],
  };
  await expect(
    changeSharing(
      connection,
      info,
      { type: 'revoke', group: info.links[0] },
      signal,
    ),
  ).rejects.toMatchObject({ key: 'teamLinks.changed' });
  expect(write).not.toHaveBeenCalled();
});

it.each([
  ['/user', { id: 2 }],
  ['/projects/17', { ...project, ...permissions(40) }],
  ['/projects/17', { ...project, archived: true }],
  ['/projects/17', { ...project, marked_for_deletion_on: 'tomorrow' }],
  ['/projects/17', { ...project, path_with_namespace: 'other/app' }],
  ['/projects/17/share_locations', []],
  ['/groups/13', { ...invitee, id: 9 }],
  ['/groups/13', { ...invitee, archived: true }],
  ['/groups/13', { ...invitee, full_path: 'other/path' }],
] as const)(
  'checks source and target identity and permissions before inviting (case %#)',
  async (path, value) => {
    const { connection, signal, reads, write } = setup();
    const info = await readSharing(connection, projectScope, signal);
    reads[path] = value;
    await expect(
      changeSharing(connection, info, grant(), signal),
    ).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  },
);

it.each([
  ['/groups/8/members/all/1', { id: 1, access_level: 40 }],
  ['/groups/13/members/all/1', { id: 1, access_level: 5 }],
  ['/groups/8', { ...group, plan: 'free' }],
] as const)(
  'does not grant after a group permission or plan change (case %#)',
  async (path, value) => {
    const { connection, signal, reads, write } = setup();
    const info = await readSharing(connection, groupScope, signal);
    reads[path] = value;
    await expect(
      changeSharing(connection, info, { ...grant(), level: 5 }, signal),
    ).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  },
);

it('excludes the target itself and groups outside a locked hierarchy', async () => {
  const { connection, signal, reads } = setup();
  reads['/groups/8'] = {
    ...group,
    prevent_sharing_groups_outside_hierarchy: true,
  };
  reads['/groups'] = [
    group,
    invitee,
    { ...invitee, id: 12, full_path: 'platform-other/group' },
  ];
  const info = await readSharing(connection, groupScope, signal);
  expect(await findGroups(connection, info, 'group', signal)).toEqual([
    candidate(invitee),
  ]);
});

it.each([
  { level: 5 },
  { level: 0 },
  { expires: '2020-01-01' },
  { expires: '2036-02-31' },
])('blocks invalid grant values %o', async (patch) => {
  const { connection, signal, write } = setup();
  const info = await readSharing(connection, projectScope, signal);
  await expect(
    changeSharing(connection, info, { ...grant(), ...patch }, signal),
  ).rejects.toThrow();
  expect(write).not.toHaveBeenCalled();
});
it.each(['navigation', 'account', 'selection'])(
  'cancels a pending check after %s changed',
  async (reason) => {
    const { connection, signal, controller, write } = setup();
    const info = await readSharing(connection, projectScope, signal);
    const choice = grant();
    const result = changeSharing(connection, info, choice, signal);
    if (reason === 'selection') choice.level = 50;
    if (reason === 'account') connection.gitToken = 'changed';
    if (reason === 'navigation') controller.abort();
    await expect(result).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  },
);
it.each([
  () => new Response(null, { status: 500 }),
  () => Response.json({ ...created, group_id: 9 }),
  () => Response.json({ ...created, expires_at: null }),
  () => Response.json({ ...created, group_access: 50 }),
  () => {
    throw new Error('interrupted');
  },
])('does not retry an ambiguous POST (case %#)', async (response) => {
  const { connection, signal, write } = setup();
  const info = await readSharing(connection, projectScope, signal);
  write.mockImplementationOnce(response);
  await expect(
    changeSharing(connection, info, grant(), signal),
  ).rejects.toMatchObject({ key: 'teamLinks.uncertain' });
  expect(write).toHaveBeenCalledOnce();
});
