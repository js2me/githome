import { afterEach, expect, it, vi } from 'vitest';
import {
  blockedByDeletion,
  getManagementAccess,
  mayPurge,
} from './management-access';

const connection = {
  id: 'a',
  provider: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'fixture',
} as const;
const resource = {
  kind: 'projects',
  id: 6,
  name: 'Demo',
  fullPath: 'team/demo',
} as const;
const signal = new AbortController().signal;
const project = {
  id: 'gid://gitlab/Project/6',
  userPermissions: { edit: false, mirrors: true, delete: false },
};

function replies(...data: unknown[]) {
  const fetch = vi
    .fn()
    .mockImplementation(async () => Response.json(data.shift()));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

it('matches a project by numeric identity even among identically named favourites', async () => {
  for (const [found, more, expected] of [
    [true, true, true],
    [false, false, false],
    [false, true, undefined],
  ] as const) {
    const nodes = [
      { id: 'gid://gitlab/Project/16' },
      ...(found ? [project] : []),
    ];
    const fetch = replies({
      data: {
        subject: project,
        currentUser: {
          starredProjects: { nodes, pageInfo: { hasNextPage: more } },
        },
      },
    });
    const grants = await getManagementAccess(connection, resource, signal);
    expect(grants).toMatchObject(project.userPermissions);
    expect(grants.starred).toBe(expected);
    expect(JSON.parse(fetch.mock.calls[0][1].body).variables).toEqual({
      path: 'team/demo',
      name: 'Demo',
    });
  }
});

it('distinguishes creating projects from creating subgroups', async () => {
  for (const [level, threshold, administrator, allowed] of [
    [40, 'owner', false, false],
    [40, 'maintainer', false, true],
    [50, 'owner', false, true],
    [0, 'owner', true, true],
  ] as const) {
    replies({
      data: {
        subject: {
          id: 'gid://gitlab/Group/6',
          subgroupCreationLevel: threshold,
          maxAccessLevel: { integerValue: level },
          userPermissions: { administrator, createProject: false },
        },
      },
    });
    expect(
      await getManagementAccess(
        connection,
        { ...resource, kind: 'groups' },
        signal,
      ),
    ).toMatchObject({ createProject: false, createGroup: allowed });
  }
});

it('retries a smaller permission selection on older GitLab schemas', async () => {
  const fetch = replies(
    {
      errors: [
        { message: 'Unknown field', extensions: { code: 'undefinedField' } },
      ],
    },
    { data: { subject: project } },
  );
  expect(await getManagementAccess(connection, resource, signal)).toEqual(
    project.userPermissions,
  );
  expect(fetch.mock.calls[1][1].body).not.toContain('adminRemoteMirror');
  expect(fetch.mock.calls[1][1].body).not.toContain('starredProjects');
  expect(fetch.mock.calls[1][1].body).not.toContain('markedForDeletion');
});

it('keeps permission and parent checks on GitLab with no self-deletion fields', async () => {
  const fields = ['isSelfDeletionScheduled', 'isSelfDeletionInProgress'];
  const fetch = replies(
    {
      errors: fields.map((fieldName) => ({
        message: 'Unknown field',
        extensions: { code: 'undefinedField', fieldName },
      })),
    },
    {
      data: { subject: { ...project, markedForDeletion: true } },
    },
  );
  const grants = await getManagementAccess(connection, resource, signal);
  const query = JSON.parse(fetch.mock.calls[1][1].body).query;
  expect(query).toContain('markedForDeletion');
  expect(query).toContain('adminRemoteMirror');
  expect(query).not.toContain('isSelfDeletion');
  expect(grants.parentDeletion).toBe(true);
  expect(blockedByDeletion(grants)).toBe(true);
  expect(mayPurge(grants)).toBe(false);
});

it('does not treat a pending resource on an older schema as inherited or eligible for purge', async () => {
  replies({
    data: {
      subject: {
        ...project,
        markedForDeletion: true,
        userPermissions: { delete: true },
      },
    },
  });
  const grants = await getManagementAccess(
    connection,
    { ...resource, pending: true },
    signal,
  );
  expect(grants.parentDeletion).toBeFalsy();
  expect(mayPurge(grants)).toBe(false);
});

it('ignores an unsupported API but rejects a different project that took the same path', async () => {
  replies(
    { errors: [{ message: 'Forbidden' }] },
    { data: { subject: { ...project, id: 'gid://gitlab/Project/9' } } },
  );
  expect(await getManagementAccess(connection, resource, signal)).toEqual({});
  await expect(
    getManagementAccess(connection, resource, signal),
  ).rejects.toThrow();
});

it.each([
  [30, false, false],
  [40, false, true],
  [50, false, true],
  [0, true, true],
] as const)(
  'checks push rules independently of resource editing at level %s, admin %s',
  async (level, administrator, expected) => {
    for (const kind of ['projects', 'groups'] as const) {
      const fetch = replies({
        data: {
          subject: {
            id: `gid://gitlab/${kind === 'groups' ? 'Group' : 'Project'}/6`,
            userPermissions: { edit: false, administrator },
            maxAccessLevel: { integerValue: level },
          },
        },
      });
      const access = await getManagementAccess(
        connection,
        { ...resource, kind },
        signal,
      );
      expect(!!access.pushRules).toBe(expected);
      expect(access.edit).toBe(false);
      expect(fetch.mock.calls[0][1].body).toContain('maxAccessLevel');
      expect(fetch.mock.calls[0][1].body).toContain('adminAllResources');
    }
  },
);
