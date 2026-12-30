import { afterEach, expect, it, vi } from 'vitest';
import { manageResource, type Resource } from '../management';
import type { ManagementAccess } from '../management-access';

const connection = {
  id: 'lab',
  provider: 'gitlab',
  gitlabUrl: 'https://example.test',
  gitToken: 'fixture',
} as const;
const project: Resource = {
  kind: 'projects',
  id: 81,
  fullPath: 'space/tool',
  name: 'Tool',
  path: 'tool',
  description: 'Original',
  visibility: 'private',
  pending: false,
  repository_access_level: 'enabled',
  merge_requests_access_level: 'enabled',
  builds_access_level: 'private',
};

function fixture(
  changes: Record<string, unknown> = {},
  grants: ManagementAccess = { edit: true },
  parentDeletion = false,
) {
  const latest = {
    ...project,
    path_with_namespace: project.fullPath,
    ...changes,
  };
  const fetch = vi
    .fn()
    .mockImplementation(async (url: string, init: RequestInit = {}) => {
      if (url.endsWith('/api/graphql'))
        return Response.json({
          data: {
            subject: {
              id: 'gid://gitlab/Project/81',
              markedForDeletion: parentDeletion,
              isSelfDeletionScheduled: false,
              userPermissions: grants,
            },
          },
        });
      if (init.method === 'PUT')
        return Response.json({ ...latest, ...JSON.parse(String(init.body)) });
      return Response.json(latest);
    });
  vi.stubGlobal('fetch', fetch);
  return () =>
    fetch.mock.calls
      .filter(([, init]) => init?.method === 'PUT')
      .map(([, init]) => JSON.parse(init.body));
}
const submit = (fields: Record<string, string>, previous?: ManagementAccess) =>
  manageResource(
    connection,
    project,
    'edit',
    fields,
    '',
    new AbortController().signal,
    undefined,
    previous,
  );
afterEach(() => vi.unstubAllGlobals());

it('rechecks the changed property without overwriting unrelated updates from another session', async () => {
  const writes = fixture({ description: 'Someone else edited this' });
  await expect(submit({ name: 'New title' })).resolves.toMatchObject({
    name: 'New title',
    description: 'Someone else edited this',
  });
  expect(writes()).toEqual([{ name: 'New title' }]);
});

it.each([
  { description: 'Other editor' },
  { path_with_namespace: 'other/tool' },
  { archived: true },
  { id: 98 },
  { marked_for_deletion_on: '2027-01-02' },
])(
  'stops a stale edit when the latest resource has changed %o',
  async (changes) => {
    const writes = fixture(changes);
    await expect(submit({ description: 'My edit' })).rejects.toThrow();
    expect(writes()).toEqual([]);
  },
);

it.each([
  { builds_access_level: 'disabled' },
  { visibility: 'public' },
  { repository_access_level: 'disabled' },
])('checks the relevant access settings as one unit %o', async (changes) => {
  const writes = fixture(changes);
  await expect(
    submit({ merge_requests_access_level: 'private' }),
  ).rejects.toMatchObject({ key: 'management.editConflict' });
  expect(writes()).toEqual([]);
});

it.each([
  [{ edit: false }, { description: 'Other' }],
  [{ rename: false }, { path: 'new' }],
  [{ visibility: false }, { visibility: 'public' }],
] as const)(
  'blocks updates after permissions change %o',
  async (grants, fields) => {
    const writes = fixture({}, grants);
    await expect(submit(fields)).rejects.toMatchObject({
      key: 'management.editAccessChanged',
    });
    expect(writes()).toEqual([]);
  },
);

it('fails closed if a permission was confirmed when the dialog opened but not at submit time', async () => {
  const writes = fixture({}, {});
  await expect(
    submit({ name: 'Renamed' }, { edit: true }),
  ).rejects.toMatchObject({ key: 'management.editAccessChanged' });
  expect(writes()).toEqual([]);
});

it('does not modify a project affected by deletion of its parent', async () => {
  const writes = fixture({}, { edit: true }, true);
  await expect(submit({ description: 'Changed' })).rejects.toMatchObject({
    key: 'management.parentDeletion',
  });
  expect(writes()).toEqual([]);
});
