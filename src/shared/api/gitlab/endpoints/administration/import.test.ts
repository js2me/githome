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
afterEach(() => vi.unstubAllGlobals());
it.each(['projects', 'groups'] as const)(
  'uploads an archive to %s without overwriting existing resources',
  async (kind) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ id: 42 }));
    vi.stubGlobal('fetch', fetch);
    const form = new FormData();
    form.set('name', 'Example');
    form.set('path', 'example');
    form.set('target', '20');
    form.set('overwrite', 'true');
    form.set('file', new Blob(['archive']), 'test.tar.gz');
    expect(await importArchive(connection, kind, form, signal)).toBe(42);
    const [url, request] = fetch.mock.calls[0];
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
