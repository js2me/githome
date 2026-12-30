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
  verifyMirror,
} from './tools';
import { verifyResource } from './verification';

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
    .mockResolvedValueOnce(
      new Response(
        new Blob(['archive'])
          .stream()
          .pipeThrough(new CompressionStream('gzip')),
      ),
    );
  vi.stubGlobal('fetch', fetch);
  await startExport(scope);
  expect(await exportStatus(scope)).toBe('finished');
  await startExport(group);
  expect(await exportStatus(group)).toBeUndefined();
  const archive = await downloadExport(group);
  const unpacked = archive
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  expect(await new Response(unpacked).text()).toBe('archive');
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
it.each(['<html>Login</html>', '{"message":"not ready"}', ''])(
  'rejects a non-archive download even on HTTP 200',
  async (body) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)));
    await expect(downloadExport(scope)).rejects.toMatchObject({
      key: 'management.notReady',
    });
  },
);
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
  form.set('mirror', 'https://example.org/x');
  form.set('user', 'service@org');
  form.set('password', '%2F#@');
  expect(mirrorFields(form).url).toBe(
    'https://service%40org:%252F%23%40@example.org/x',
  );
});
it('allows bare and known_hosts SSH public keys, rejects private keys and keeps branch filters exclusive', () => {
  const form = new FormData();
  form.set('mirror', 'ssh://git@example.org/path.git');
  form.set('hostKeys', 'ssh-ed25519 AAAA\n\nexample.org ssh-rsa BBBB test\n');
  form.set('filter', 'pattern');
  expect(() => mirrorFields(form)).toThrow();
  form.set('pattern', '^main$');
  const fields = mirrorFields(form);
  expect(fields).toMatchObject({
    auth_method: 'ssh_public_key',
    host_keys: ['ssh-ed25519 AAAA', 'example.org ssh-rsa BBBB test'],
    mirror_branch_regex: '^main$',
  });
  expect(fields).not.toHaveProperty('only_protected_branches');
  for (const key of [
    '-----BEGIN OPENSSH PRIVATE KEY-----\nAAAA',
    'ssh-rsa',
    'ssh-ed25519 ***',
  ]) {
    form.set('hostKeys', key);
    expect(() => mirrorFields(form)).toThrow();
  }
});
it('revalidates the mirror path and settings, ignoring redacted credentials and transient sync status', async () => {
  const raw = {
    id: 7,
    url: 'https://u:secret@host.test/group/repo',
    enabled: true,
    update_status: 'started',
    only_protected_branches: true,
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([raw]))
    .mockResolvedValueOnce(
      Response.json({
        ...raw,
        url: 'https://*****:*****@host.test/group/repo',
        update_status: 'finished',
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ ...raw, url: 'https://host.test/group/moved' }),
    )
    .mockResolvedValueOnce(Response.json({ ...raw, enabled: false }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  const [expected] = await listMirrors(scope);
  await verifyMirror(scope, expected);
  for (let i = 0; i < 3; i++)
    await expect(verifyMirror(scope, expected)).rejects.toMatchObject({
      key: 'management.mirrorChanged',
    });
  expect(fetch.mock.calls[1][0]).toMatch(/\/remote_mirrors\/7$/);
  expect(fetch.mock.calls[1][1].cache).toEqual('no-store');
});
it.each([
  { id: 31 },
  { path_with_namespace: 'team/moved' },
  { archived: true },
  { marked_for_deletion_on: '2026-12-31' },
])(
  'blocks writes against a moved, replaced or inactive project',
  async (change) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          id: 25,
          path_with_namespace: 'group/demo',
          ...change,
        }),
      ),
    );
    await expect(verifyResource(scope)).rejects.toMatchObject({
      key: 'management.changed',
    });
  },
);
it('updates only changed SSH mirror fields without re-sending a URL or stale credentials', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([
        {
          id: 7,
          url: 'ssh://git@host.test/path.git',
          auth_method: 'password',
          only_protected_branches: false,
          keep_divergent_refs: true,
          mirror_branch_regex: '^main$',
          host_keys: [{ fingerprint_sha256: 'SHA256:example' }],
        },
      ]),
    )
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', fetch);
  const [mirror] = await listMirrors(scope);
  expect(mirror.fingerprints).toEqual(['SHA256:example']);
  const form = new FormData();
  form.set('mirror', 'https://host.test/replacement');
  form.set('password', 'unused');
  form.set('filter', 'pattern');
  form.set('pattern', '^main$');
  form.set('divergent', 'on');
  form.set('authentication', 'password');
  await changeMirror(scope, mirror, form);
  expect(fetch).toHaveBeenCalledTimes(1);
  form.set('authentication', 'ssh_public_key');
  form.set('hostKeys', 'ssh-ed25519 AAAA');
  form.set('filter', 'protected');
  await changeMirror(scope, mirror, form);
  const [path, request] = fetch.mock.calls[1];
  expect(path.endsWith('/remote_mirrors/7')).toBe(true);
  expect(request.method).toBe('PUT');
  expect(JSON.parse(request.body)).toEqual({
    auth_method: 'ssh_public_key',
    host_keys: ['ssh-ed25519 AAAA'],
    only_protected_branches: true,
  });
});
