import { afterEach, expect, it, vi } from 'vitest';
import { importArchive, projectImportStatus } from './import';
import {
  getPullMirror,
  pullFields,
  savePullMirror,
  syncPullMirror,
} from './pull';
import type { ToolScope } from './tools';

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
const { connection, signal } = scope;
const archive = () =>
  new Response(
    new Blob(['archive']).stream().pipeThrough(new CompressionStream('gzip')),
  ).blob();
afterEach(() => vi.unstubAllGlobals());
it.each(['projects', 'groups'] as const)(
  'uploads an archive to %s without overwriting existing resources',
  async (kind) => {
    const destination = { id: 20, full_path: 'team', kind: 'group' } as const;
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json(destination))
      .mockResolvedValueOnce(Response.json({ id: 42 }));
    vi.stubGlobal('fetch', fetch);
    const form = new FormData();
    form.set('name', 'Example');
    form.set('path', 'example');
    form.set('target', '20');
    form.set('overwrite', 'true');
    form.set('file', await archive(), 'test.tar.gz');
    expect(
      await importArchive(connection, kind, form, signal, destination),
    ).toBe(42);
    expect(fetch.mock.calls[0][0]).toContain('/groups/20');
    const [url, request] = fetch.mock.calls[1];
    expect(url.endsWith(`/${kind}/import`)).toBe(true);
    expect(
      request.body.get(kind === 'groups' ? 'parent_id' : 'namespace_id'),
    ).toBe('20');
    expect(request.body.get('overwrite')).toBe(
      kind === 'groups' ? null : 'false',
    );
    expect(request.body.get('file').name).toBe('test.tar.gz');
  },
);
it('does not upload to a renamed group and preserves parentless imports on GitLab.com', async () => {
  const destination = { id: 20, full_path: 'team', kind: 'group' } as const;
  const remote = { ...connection, gitlabUrl: 'https://gitlab.com' };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ...destination, full_path: 'renamed' }),
    )
    .mockResolvedValueOnce(Response.json({ id: 42 }));
  vi.stubGlobal('fetch', fetch);
  const form = new FormData();
  form.set('name', 'Archive');
  form.set('path', 'archive');
  form.set('target', '20');
  form.set('file', await archive(), 'test.tar.gz');
  await expect(
    importArchive(remote, 'groups', form, signal, destination),
  ).rejects.toMatchObject({ key: 'management.destinationChanged' });
  expect(fetch).toHaveBeenCalledTimes(1);
  form.delete('target');
  expect(await importArchive(remote, 'groups', form, signal)).toBe(42);
  expect(fetch.mock.calls[1][1].body.has('parent_id')).toBe(false);
});
it('refuses empty or fake archive data, invalid paths, and unsafe parent IDs before upload', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const form = new FormData();
  form.set('name', 'Example');
  form.set('path', 'example');
  for (const body of ['', 'not gzip']) {
    form.set('file', new Blob([body]), 'example.tar.gz');
    await expect(
      importArchive(connection, 'groups', form, signal),
    ).rejects.toMatchObject({ key: 'management.invalidFile' });
  }
  form.set('file', await archive(), 'example.tar.gz');
  form.set('target', '12e4');
  await expect(
    importArchive(connection, 'groups', form, signal),
  ).rejects.toMatchObject({ key: 'management.invalidId' });
  form.set('path', '../other');
  await expect(
    importArchive(connection, 'groups', form, signal),
  ).rejects.toMatchObject({ key: 'management.invalidPath' });
  expect(fetch).not.toHaveBeenCalled();
});
it('redacts error details from denied import requests', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(new Response('sensitive message', { status: 403 })),
  );
  const form = new FormData();
  form.set('name', 'Example');
  form.set('path', 'example');
  form.set('file', await archive(), 'secret.tar.gz');
  const result = importArchive(connection, 'projects', form, signal);
  await expect(result).rejects.toMatchObject({ key: 'gitlab.apiError' });
  await expect(result).rejects.toThrow(/403/);
  await expect(result).rejects.not.toThrow(/sensitive/);
});
it('reports import failure counts without raw server messages', async () => {
  const fetch = vi.fn().mockResolvedValue(
    Response.json({
      import_status: 'finished',
      failed_relations: [{ error: 'secret' }],
    }),
  );
  vi.stubGlobal('fetch', fetch);
  const status = await projectImportStatus(connection, 42, signal);
  expect(status).toContain('finished');
  expect(status).toContain('1');
  expect(status).not.toContain('secret');
  expect(fetch.mock.calls[0][0].endsWith('/projects/42/import')).toBe(true);
});
it('keeps pull mirror credentials and last errors out of view data, supports a forced retry', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        enabled: true,
        url: 'https://user:secret@host.test/project.git',
        last_error: 'secret',
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  const result = await getPullMirror(scope);
  expect(result?.host).toBe('host.test');
  expect(JSON.stringify(result)).not.toContain('secret');
  await syncPullMirror(scope, true);
  expect(
    fetch.mock.calls[1][0].endsWith('/projects/25/mirror/pull?force=true'),
  ).toBe(true);
});
it('never submits mutually exclusive branch filters or credentials in a pull URL', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal('fetch', fetch);
  const form = new FormData();
  form.set('filter', 'pattern');
  form.set('pattern', '^main');
  form.set('url', 'https://user:secret@host.test/project.git');
  expect(() => pullFields(form)).toThrow();
  form.set('url', 'https://host.test/project.git');
  form.set('user', 'user');
  form.set('password', 'secret');
  await savePullMirror(scope, form);
  const [url, request] = fetch.mock.calls[0];
  expect(url.endsWith('/projects/25/mirror/pull')).toBe(true);
  const body = JSON.parse(request.body);
  expect(body).toMatchObject({
    mirror_branch_regex: '^main',
    url: 'https://host.test/project.git',
    auth_user: 'user',
    auth_password: 'secret',
  });
  expect(body).not.toHaveProperty('only_mirror_protected_branches');
  form.set('filter', 'protected');
  expect(pullFields(form)).not.toHaveProperty('mirror_branch_regex');
});
it('supports rotating credentials only for a known HTTPS source and detects a changed path on that host', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ id: 1, url: 'https://host.test/private/path' }),
    )
    .mockResolvedValueOnce(
      Response.json({ id: 1, url: 'https://host.test/private/other' }),
    )
    .mockResolvedValueOnce(
      Response.json({ id: 1, url: 'ssh://git@host.test/private/path' }),
    );
  vi.stubGlobal('fetch', fetch);
  const current = await getPullMirror(scope);
  expect(JSON.stringify(current)).not.toContain('private');
  expect((await getPullMirror(scope))?.revision).not.toEqual(current?.revision);
  const form = new FormData();
  form.set('user', 'robot');
  expect(() => pullFields(form, current)).toThrow();
  form.set('password', 'token');
  const fields = pullFields(form, current);
  expect(fields).toMatchObject({ auth_user: 'robot', auth_password: 'token' });
  expect(fields).not.toHaveProperty('url');
  expect(() => pullFields(form, null)).toThrow();
  expect(() => pullFields(form)).toThrow();
  const ssh = await getPullMirror(scope);
  expect(() => pullFields(form, ssh)).toThrow();
});
