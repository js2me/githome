import { afterEach, describe, expect, it, vi } from 'vitest';
import { manageResource, operations, type Resource } from './management';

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
      expect(fetch.mock.calls).toHaveLength(2);
      expect(
        fetch.mock.calls[1][0].endsWith(`/api/v4/${resource.kind}/42`),
      ).toBe(true);
      expect(fetch.mock.calls[1][1].method).toBe('DELETE');
    },
  );
  it('restricts actions on pending and archived groups', () => {
    expect(operations({ ...group, pending: true })).toEqual(['restore']);
    expect(operations({ ...group, archived: true })).toEqual([
      'unarchive',
      'delete',
    ]);
  });
  it('uses POST for group transfers and PUT for projects', async () => {
    const fetch = mock({
      id: 42,
      full_path: group.fullPath,
      path_with_namespace: project.fullPath,
    });
    await manageResource(
      connection,
      group,
      'transfer',
      { group_id: 9 },
      group.fullPath,
      signal,
    );
    await manageResource(
      connection,
      project,
      'transfer',
      { namespace: 9 },
      project.fullPath,
      signal,
    );
    expect(fetch.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      body: '{"group_id":9}',
    });
    expect(fetch.mock.calls[3][1]).toMatchObject({
      method: 'PUT',
      body: '{"namespace":9}',
    });
  });
});
