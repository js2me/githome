import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Resource, ResourceKind } from '../management';
import { avatarReference } from './read';
import { loadAvatar, updateAvatar } from './write';

function image(value: number) {
  const bytes = new Uint8Array([
    137,
    80,
    78,
    71,
    13,
    10,
    26,
    10,
    0,
    0,
    0,
    value,
  ]);
  return new File([bytes], 'logo.png', { type: 'image/png' });
}
const remote = 'https://external.test/avatar.png?private_token=discard&v=123';
const repo = 'https://gitlab.test/team/app/-/avatar';
const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'test-token',
};
function stub(kind: ResourceKind = 'projects') {
  const resource: Resource = {
    id: 7,
    kind,
    fullPath: 'team/app',
    name: 'App',
    path: 'app',
    visibility: 'private',
    description: '',
    pending: false,
    avatar_url: remote,
  };
  const controller = new AbortController();
  const scope = { resource, signal: controller.signal, connection };
  const server = {
    avatar: image(1) as Blob | null,
    record: {
      id: 7,
      path_with_namespace: 'team/app',
      full_path: 'team/app',
      avatar_url: remote as string | null,
      archived: false,
      marked_for_deletion_on: null as string | null,
    },
    edit: true as boolean | undefined,
    scheduled: false,
    status: 200,
    writes: [] as FormData[],
    requests: [] as string[],
    verify: true,
    repo: false,
    deny: false,
  };
  function servePicture(url: string, init: RequestInit) {
    expect(init).toMatchObject({ cache: 'no-store', redirect: 'error' });
    if (server.deny)
      return new Response('login', {
        headers: { 'Content-Type': 'text/html' },
      });
    if (url.includes('/repository/files/'))
      return url.endsWith('/logo.png/raw?ref=HEAD')
        ? new Response(image(5))
        : new Response(null, { status: 404 });
    return server.avatar
      ? new Response(server.avatar)
      : new Response(null, { status: 404 });
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      server.requests.push(url);
      if (url.endsWith('/api/graphql'))
        return Response.json({
          data: {
            subject: {
              id: `gid://gitlab/${kind === 'groups' ? 'Group' : 'Project'}/7`,
              userPermissions: { edit: server.edit },
              markedForDeletion: server.scheduled,
              isSelfDeletionScheduled: false,
            },
          },
        });
      if (url.endsWith('/avatar') || url.includes('/repository/files/')) {
        return servePicture(url, init);
      }
      expect(url).toContain(`/api/v4/${kind}/7`);
      if (init.method === 'PUT') {
        expect(init.redirect).toBe('error');
        const body = init.body as FormData;
        server.writes.push(body);
        if (server.status !== 200)
          return new Response(null, { status: server.status });
        const part = body.get('avatar');
        if (server.verify) {
          server.avatar = part instanceof Blob ? part : null;
          server.record.avatar_url = server.avatar
            ? remote
            : server.repo
              ? repo
              : null;
        }
      } else expect(init.cache).toBe('no-store');
      return Response.json(server.record);
    }),
  );
  return { scope, server, controller };
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('avatar updates', () => {
  it.each(['projects', 'groups'] as const)(
    'sends the avatar only by multipart PUT for %s and removes with a blank field',
    async (kind) => {
      const { scope, server } = stub(kind);
      const original = await loadAvatar(scope);
      server.record.avatar_url = remote.replace('123', '456');
      const upload = image(2);
      const saved = await updateAvatar(scope, original, upload);
      expect(saved?.image?.size).toBe(upload.size);
      expect([...server.writes[0].entries()]).toEqual([['avatar', upload]]);
      expect(await updateAvatar(scope, saved!, null)).toMatchObject({
        image: null,
        address: null,
      });
      expect([...server.writes[1].entries()]).toEqual([['avatar', '']]);
      expect(
        server.requests.every(
          (url) =>
            !url.includes('external.test') && !url.includes('test-token'),
        ),
      ).toBe(true);
    },
  );
  it.each([
    ['identity', { id: 8 }],
    ['path', { path_with_namespace: 'other/app' }],
    ['archived', { archived: true }],
    ['pending', { marked_for_deletion_on: '2027-01-01' }],
    ['avatar address', { avatar_url: 'https://external.test/another.png' }],
    ['missing avatar field', { avatar_url: undefined }],
  ])('blocks changed %s', async (_case, fields) => {
    const { scope, server } = stub();
    const original = await loadAvatar(scope);
    Object.assign(server.record, fields);
    await expect(updateAvatar(scope, original, null)).rejects.toThrow();
    expect(server.writes).toEqual([]);
  });
  it.each([{ edit: false }, { edit: undefined }, { scheduled: true }])(
    'requires current edit access %j',
    async (change) => {
      const { scope, server } = stub('groups');
      const original = await loadAvatar(scope);
      Object.assign(server, change);
      await expect(
        updateAvatar(scope, original, image(2)),
      ).rejects.toMatchObject({ key: 'management.editAccessChanged' });
      expect(server.writes).toEqual([]);
    },
  );
  it('rejects stale content under a matching URL', async () => {
    const { scope, server } = stub();
    const original = await loadAvatar(scope);
    server.avatar = image(9);
    await expect(updateAvatar(scope, original, image(2))).rejects.toMatchObject(
      { key: 'resourceAvatar.changed' },
    );
    expect(server.writes).toEqual([]);
  });
  it('distinguishes rejected and accepted but unverified writes', async () => {
    const { scope, server } = stub();
    const original = await loadAvatar(scope);
    server.status = 403;
    await expect(updateAvatar(scope, original, image(2))).rejects.toMatchObject(
      { status: 403 },
    );
    server.status = 200;
    server.verify = false;
    expect(await updateAvatar(scope, original, image(2))).toBeUndefined();
    expect(server.writes.length).toBe(2);
  });
  it('never treats a sign-in HTML document as an avatar', async () => {
    const { scope, server } = stub();
    server.deny = true;
    await expect(loadAvatar(scope)).rejects.toMatchObject({
      key: 'resourceAvatar.unavailable',
    });
    expect(server.writes).toEqual([]);
  });
  it('recognizes repository logo fallback without offering to delete files', async () => {
    const { scope, server } = stub();
    const original = await loadAvatar(scope);
    server.repo = true;
    const restored = await updateAvatar(scope, original, null);
    expect(restored).toMatchObject({
      repository: true,
      address: '/team/app/-/avatar',
    });
    expect(restored?.image?.size).toBe(image(5).size);
    await expect(updateAvatar(scope, restored!, null)).rejects.toThrow();
    expect(server.writes.length).toBe(1);
    expect(await updateAvatar(scope, restored!, image(2))).toMatchObject({
      repository: false,
    });
  });
  it('keeps only paths and numeric revisions in cached references', () => {
    expect(avatarReference(connection, remote)).toBe('/avatar.png?v=123');
    expect(avatarReference(connection, '/image.png?v=signed#secret')).toBe(
      '/image.png',
    );
  });
});
