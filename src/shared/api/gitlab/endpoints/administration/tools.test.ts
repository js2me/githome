import { afterEach, expect, it, vi } from 'vitest';
import {
  changeMirror,
  downloadExport,
  exportStatus,
  listMirrors,
  mirrorFields,
  mirrorHost,
  startExport,
  type ToolScope,
} from './tools';

const scope: ToolScope = {
  connection: {
    id: 'local',
    provider: 'gitlab',
    gitlabUrl: 'https://gitlab.test',
    gitToken: 'test',
  },
  resource: {
    kind: 'projects',
    id: 25,
    name: 'demo',
    path: 'demo',
    fullPath: 'group/demo',
    description: '',
    visibility: 'private',
    pending: false,
  },
  signal: new AbortController().signal,
};
const group: ToolScope = {
  ...scope,
  resource: { ...scope.resource, kind: 'groups' },
};
afterEach(() => vi.unstubAllGlobals());
it('starts project and group exports, checks only project status and downloads the group archive', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 202 }))
    .mockResolvedValueOnce(Response.json({ export_status: 'finished' }))
    .mockResolvedValueOnce(new Response(null, { status: 202 }))
    .mockResolvedValueOnce(new Response('archive'));
  vi.stubGlobal('fetch', fetch);
  await startExport(scope);
  expect(await exportStatus(scope)).toBe('finished');
  await startExport(group);
  expect(await exportStatus(group)).toBeUndefined();
  expect(await (await downloadExport(group)).text()).toBe('archive');
  expect(
    fetch.mock.calls.map(([url, request]) => [
      url.slice(url.indexOf('/api/v4')),
      request.method ?? 'GET',
    ]),
  ).toEqual([
    ['/api/v4/projects/25/export', 'POST'],
    ['/api/v4/projects/25/export', 'GET'],
    ['/api/v4/groups/25/export', 'POST'],
    ['/api/v4/groups/25/export/download', 'GET'],
  ]);
});
it('reports unavailable exports without treating error pages as archives', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(null, { status: 404 })),
  );
  await expect(downloadExport(group)).rejects.toMatchObject({
    key: 'management.notReady',
  });
});
it('discards mirror credentials, raw paths and server errors; handles bodyless sync', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([
        {
          id: 7,
          url: 'https://user:secret@host.test/private/project?token=secret',
          enabled: true,
          update_status: 'finished',
          last_error: 'secret',
        },
      ]),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  const [mirror] = await listMirrors(scope);
  expect(mirror.host).toBe('host.test');
  expect(JSON.stringify(mirror)).not.toMatch(/user|secret|private/);
  expect(mirrorHost('invalid')).toBe('—');
  await changeMirror(scope, mirror, 'sync');
  expect(
    fetch.mock.calls[1][0].endsWith('/projects/25/remote_mirrors/7/sync'),
  ).toBe(true);
  expect(fetch.mock.calls[1][1].method).toBe('POST');
});
it('requires secure mirror URLs, encodes credentials and starts disabled', () => {
  const form = new FormData();
  for (const url of [
    'http://example.org/x',
    'https://user:secret@example.org/x',
    'https://example.org/x?secret=1',
  ]) {
    form.set('mirror', url);
    expect(() => mirrorFields(form)).toThrow();
  }
  form.set('mirror', 'https://user@example.org/x');
  form.set('password', '@/?');
  expect(mirrorFields(form)).toMatchObject({
    enabled: false,
    url: 'https://user:%40%2F%3F@example.org/x',
  });
});
