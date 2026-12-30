import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getResource,
  manageResource,
  operations,
  type Resource,
} from './management';

const connection = {
  id: 'a',
  provider: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
} as const;
const group: Resource = {
  kind: 'groups',
  id: 42,
  name: 'Example',
  path: 'example',
  fullPath: 'team/example',
  description: '',
  visibility: 'private',
  pending: false,
};
const project: Resource = { ...group, kind: 'projects' };
const signal = new AbortController().signal;
function mock(response: unknown) {
  const fetch = vi
    .fn()
    .mockImplementation(() => Promise.resolve(Response.json(response)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());
describe('GitLab management API', () => {
  it('does not submit a deletion with an incomplete path', async () => {
    const fetch = mock({});
    await expect(
      manageResource(connection, group, 'delete', {}, 'example', signal),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    { id: 41, full_path: group.fullPath },
    { id: 42, full_path: 'moved/example' },
    { id: 42, full_path: group.fullPath, marked_for_deletion_on: '2027-01-01' },
  ])('blocks stale deletions for %o', async (response) => {
    const fetch = mock(response);
    await expect(
      manageResource(connection, group, 'delete', {}, group.fullPath, signal),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].cache).toBe('no-store');
  });
  it.each([group, project])(
    'uses ordinary deletion for $kind without permanent removal',
    async (resource) => {
      const fetch = mock({
        id: 42,
        full_path: group.fullPath,
        path_with_namespace: project.fullPath,
      });
      await manageResource(
        connection,
        resource,
        'delete',
        {},
        resource.fullPath,
        signal,
      );
      expect(fetch.mock.calls).toHaveLength(3);
      expect(fetch.mock.calls[1][0]).toContain('/api/graphql');
      expect(
        fetch.mock.calls[2][0].endsWith(`/api/v4/${resource.kind}/42`),
      ).toBe(true);
      expect(fetch.mock.calls[2][1].method).toBe('DELETE');
    },
  );
  it.each([group, project])(
    'stops deletion of nested $kind when the parent was scheduled after confirmation',
    async (resource) => {
      const fetch = mock({})
        .mockResolvedValueOnce(
          Response.json({
            id: 42,
            full_path: resource.fullPath,
            path_with_namespace: resource.fullPath,
          }),
        )
        .mockResolvedValueOnce(
          Response.json({
            data: {
              subject: {
                id: `gid://gitlab/${resource.kind === 'projects' ? 'Project' : 'Group'}/42`,
                userPermissions: { delete: true },
                markedForDeletion: true,
                isSelfDeletionScheduled: false,
                isSelfDeletionInProgress: false,
              },
            },
          }),
        );
      await expect(
        manageResource(
          connection,
          resource,
          'delete',
          {},
          resource.fullPath,
          signal,
        ),
      ).rejects.toMatchObject({ key: 'management.parentDeletion' });
      expect(
        fetch.mock.calls.some(([, init]) => init.method === 'DELETE'),
      ).toBe(false);
    },
  );
  it('restricts actions on pending and archived groups', () => {
    expect(operations({ ...group, pending: true })).toEqual(['restore']);
    expect(operations({ ...group, archived: true })).toEqual([
      'unarchive',
      'delete',
    ]);
  });
  it.each([
    ['groups', null, 'https://gitlab.example'],
    ['projects', 8, 'https://gitlab.com'],
    ['projects', 8, 'https://example.gitlab-dedicated.com'],
  ] as const)(
    'never offers immediate deletion for %s under %s on %s',
    async (kind, parent_id, gitlabUrl) => {
      mock({
        id: 42,
        parent_id,
        full_path: 'team',
        path_with_namespace: 'team/demo',
        marked_for_deletion_on: '2026-03-04',
      });
      const latest = await getResource(
        { ...connection, gitlabUrl },
        kind,
        42,
        signal,
      );
      expect(operations(latest)).toEqual(['restore']);
    },
  );
  it.each([group, project])(
    'only permanently removes pending $kind with the latest path and permission',
    async (subject) => {
      const fullPath = 'team/demo+1-deletion_scheduled-42';
      const data = {
        id: 42,
        full_path: fullPath,
        path_with_namespace: fullPath,
        parent_id: 9,
        marked_for_deletion_on: '2026-02-26',
      };
      const fetch = mock(data);
      const current = await getResource(connection, subject.kind, 42, signal);
      expect(operations(current)).toEqual(['restore', 'purge']);
      const remove = () =>
        manageResource(connection, current, 'purge', {}, fullPath, signal);
      for (const change of [
        { marked_for_deletion_on: null },
        { marked_for_deletion_on: '2026-03-05' },
        { full_path: 'renamed', path_with_namespace: 'renamed' },
        { id: 55 },
      ]) {
        fetch.mockResolvedValueOnce(Response.json({ ...data, ...change }));
        await expect(remove()).rejects.toThrow();
      }
      const grant = {
        id: `gid://gitlab/${subject.kind === 'projects' ? 'Project' : 'Group'}/42`,
        userPermissions: { delete: true },
        isSelfDeletionScheduled: true,
        isSelfDeletionInProgress: false,
      };
      for (const changes of [
        { isSelfDeletionScheduled: false },
        { isSelfDeletionInProgress: true },
        { userPermissions: { delete: false } },
      ]) {
        fetch
          .mockResolvedValueOnce(Response.json(data))
          .mockResolvedValueOnce(
            Response.json({ data: { subject: { ...grant, ...changes } } }),
          );
        await expect(remove()).rejects.toThrow();
      }
      expect(
        fetch.mock.calls.some(([, init]) => init.method === 'DELETE'),
      ).toBe(false);
      fetch
        .mockResolvedValueOnce(Response.json(data))
        .mockResolvedValueOnce(Response.json({ data: { subject: grant } }));
      await remove();
      const [raw, init] = fetch.mock.calls.at(-1)!;
      const url = new URL(raw, 'https://git.example');
      expect(url.pathname).toMatch(new RegExp(`/api/v4/${subject.kind}/42$`));
      expect(Object.fromEntries(url.searchParams)).toEqual({
        permanently_remove: 'true',
        full_path: fullPath,
      });
      expect(init.method).toBe('DELETE');
    },
  );
  it('restores a pending group to the new path reported by GitLab', async () => {
    const pending = {
      id: 42,
      full_path: 'team/to-delete',
      marked_for_deletion_on: '2026-02-26',
    };
    const fetch = mock(pending);
    const current = await getResource(connection, 'groups', 42, signal);
    fetch.mockResolvedValueOnce(Response.json(pending)).mockResolvedValueOnce(
      Response.json({
        ...pending,
        full_path: 'team/demo',
        marked_for_deletion_on: null,
      }),
    );
    expect(
      await manageResource(connection, current, 'restore', {}, '', signal),
    ).toMatchObject({ id: 42, fullPath: 'team/demo', pending: false });
    expect(fetch.mock.calls[2][1].method).toBe('POST');
    expect(fetch.mock.calls[2][0]).toContain('/groups/42/restore');
  });
  it('uses POST for group transfers and PUT for projects', async () => {
    const current = {
      id: 42,
      full_path: group.fullPath,
      path_with_namespace: project.fullPath,
    };
    const destination = { id: 9, full_path: 'target', kind: 'group' } as const;
    const fetch = mock(current);
    for (const item of [group, project]) {
      fetch
        .mockResolvedValueOnce(Response.json(current))
        .mockResolvedValueOnce(Response.json(destination))
        .mockResolvedValueOnce(Response.json([destination]))
        .mockResolvedValueOnce(Response.json(item));
    }
    await manageResource(
      connection,
      group,
      'transfer',
      { group_id: 9 },
      group.fullPath,
      signal,
      destination,
    );
    await manageResource(
      connection,
      project,
      'transfer',
      { namespace: 9 },
      project.fullPath,
      signal,
      destination,
    );
    expect(fetch.mock.calls[2][0]).toContain('/groups/42/transfer_locations');
    expect(fetch.mock.calls[6][0]).toContain('/projects/42/transfer_locations');
    expect(fetch.mock.calls[3][1]).toMatchObject({
      method: 'POST',
      body: '{"group_id":9}',
    });
    expect(fetch.mock.calls[7][1]).toMatchObject({
      method: 'PUT',
      body: '{"namespace":9}',
    });
  });
});
