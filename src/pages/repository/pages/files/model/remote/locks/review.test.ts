import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteRepository } from '../repository';
import { lockablePath } from '../safety/lfs';
import type { ExclusiveLock } from './exclusive';
import { type LockTarget, type PathLock, pathLockUrl } from './path-locks';
import { changeLock, reviewLocks } from './review';

const connection = {
  id: 'work',
  gitlabUrl: 'https://gitlab.test/base',
  gitToken: 'fixture',
};
const api = new RemoteRepository(connection, 42, new AbortController().signal);
const target: LockTarget = {
  project: 'group/tools',
  branch: 'topic/updates',
  defaultBranch: 'main',
  directory: false,
  path: 'a/b #.bin ',
};
const actor = { id: 18, username: 'developer', name: 'Dev' };
const date = '2026-12-01T12:00:00Z';
const locked: ExclusiveLock = {
  id: '91',
  path: target.path,
  owner: { name: actor.username },
  locked_at: date,
};
const standard = (path: string, id = 7): PathLock => ({
  id: `gid://gitlab/PathLock/${id}`,
  path,
  createdAt: date,
  user: { ...actor, id: 'gid://gitlab/User/33' },
});
const prefix = '/base/group/tools.git/info/lfs/locks';
const gid = 'gid://gitlab/Project/42';

function fixture() {
  const state = {
    user: { ...actor },
    head: 'a'.repeat(40),
    enabled: true,
    role: 30,
    projectId: 42,
    access: true,
    graphFail: false,
    rows: [] as PathLock[],
    lock: null as ExclusiveLock | null,
    mine: true,
    verify: false,
    attributes: '*.bin* lockable',
    calls: [] as { path: string; options: RequestInit }[],
    writes: [] as { path: string; body: unknown }[],
    apply: true,
    refuse: 0,
    html: false,
  };
  const lfs = (path: string, options: RequestInit) => {
    state.calls.push({ path, options });
    if (state.html)
      return new Response('<html>Login</html>', {
        headers: { 'Content-Type': 'text/html' },
      });
    if (options.method === 'GET')
      return Response.json({ locks: state.lock ? [state.lock] : [] });
    const body = JSON.parse(String(options.body));
    if (path.endsWith('/verify')) {
      if (state.verify && !body.cursor)
        return Response.json({ ours: [], theirs: [], next_cursor: 'next' });
      return Response.json({
        ours: state.mine ? [state.lock] : [],
        theirs: !state.mine ? [state.lock] : [],
      });
    }
    state.writes.push({ path, body });
    if (state.refuse) return new Response(null, { status: state.refuse });
    const ok = path.endsWith('/unlock');
    const response = ok ? state.lock : locked;
    if (state.apply) state.lock = ok ? null : locked;
    return Response.json({ lock: response }, { status: ok ? 200 : 201 });
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit) => {
      const key = new URL(url, 'http://localhost').pathname.replace(
        '/git-proxy/gitlab.test',
        '',
      );
      if (key.endsWith('/api/v4/projects/group%2Ftools'))
        return Response.json({
          id: state.projectId,
          path_with_namespace: target.project,
          default_branch: target.defaultBranch,
          lfs_enabled: state.enabled,
          permissions: { project_access: { access_level: state.role } },
        });
      if (key.endsWith('/api/v4/user')) return Response.json(state.user);
      if (key.endsWith('/api/graphql')) {
        const { query, variables } = JSON.parse(String(options.body));
        if (state.graphFail) return new Response(null, { status: 503 });
        if (query.includes('RepositoryLockAccess'))
          return Response.json({
            data: {
              project: {
                id: gid,
                userPermissions: { readPathLocks: state.access },
              },
            },
          });
        const offset = variables.after ? Number(variables.after) : 0;
        return Response.json({
          data: {
            project: {
              id: gid,
              pathLocks: {
                nodes: state.rows.slice(offset, offset + 1),
                pageInfo: {
                  hasNextPage: state.rows.length > offset + 1,
                  endCursor: String(offset + 1),
                },
              },
            },
          },
        });
      }
      if (key.includes('/repository/files/')) {
        if (options.method === 'HEAD')
          return new Response(null, {
            headers: { 'X-Gitlab-Commit-Id': state.head },
          });
        if (key.endsWith('/.gitattributes/raw'))
          return new Response(state.attributes);
        return new Response(null, { status: 404 });
      }
      if (key.startsWith(prefix))
        return lfs(url.slice(url.indexOf(prefix)), options);
      throw new Error(key);
    }),
  );
  return state;
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('default branch path locks', () => {
  it('preserves server subpaths and exact encoded file names, disallows ambiguous paths', () => {
    expect(pathLockUrl(connection.gitlabUrl, target)).toBe(
      'https://gitlab.test/base/group/tools/-/blob/main/a/b%20%23.bin%20?ref_type=heads',
    );
    expect(
      pathLockUrl(connection.gitlabUrl, {
        ...target,
        directory: true,
        path: 'a',
        defaultBranch: 'release/main',
      }),
    ).toBe(
      'https://gitlab.test/base/group/tools/-/tree/release%2Fmain/a?ref_type=heads',
    );
    for (const path of ['', '../tools', '/a', 'a/.', 'a/.git/config'])
      expect(
        pathLockUrl(connection.gitlabUrl, { ...target, path }),
      ).toBeUndefined();
    expect(pathLockUrl('https://u:p@gitlab.test', target)).toBeUndefined();
  });
  it('reads directory descendants across pages without invoking the LFS API', async () => {
    const state = fixture();
    state.rows = [standard('a/x'), standard('a/y', 8)];
    const result = await reviewLocks(api, {
      ...target,
      directory: true,
      path: 'a',
    });
    expect(result.paths.rows).toEqual(state.rows);
    expect(state.calls).toEqual([]);
    expect(result.action).toBeUndefined();
  });
  it('does not match siblings that only share a prefix', async () => {
    const state = fixture();
    state.rows = [standard('ab/x')];
    const result = await reviewLocks(api, {
      ...target,
      directory: true,
      path: 'a',
    });
    expect(result.paths.status).toBe('error');
  });
  it('keeps Git LFS usable on projects without default branch lock access', async () => {
    const state = fixture();
    state.access = false;
    const result = await reviewLocks(api, target);
    expect(result.paths.status).toBe('unavailable');
    expect(result.action).toBe('create');
  });
  it('blocks writes while a parent directory belongs to someone else', async () => {
    const state = fixture();
    state.rows = [standard('a')];
    state.lock = locked;
    const result = await reviewLocks(api, target);
    expect(result.paths.rows[0].path).toBe('a');
    expect(result.action).toBeUndefined();
  });
});

describe('Git LFS exclusive lock protocol', () => {
  it('recognizes lockable attributes including files stored outside LFS', () => {
    expect(lockablePath('file.png', ['*.png filter=lfs lockable'])).toBe(true);
    expect(
      lockablePath('a/movie.mp4', ['*.mp4 lockable', 'movie.mp4 -lockable']),
    ).toBe(false);
    expect(lockablePath('a/manual.pdf', ['', 'manual.pdf lockable'])).toBe(
      true,
    );
    expect(lockablePath('video.mov', ['*.mov filter=lfs'])).toBe(false);
    expect(
      lockablePath('video.mov', ['**/video.mov lockable']),
    ).toBeUndefined();
  });
  it('creates, re-reads ownership, then releases exactly the verified ID without force', async () => {
    const state = fixture();
    state.verify = true;
    const review = await reviewLocks(api, target);
    expect(review.action).toBe('create');
    expect(state.writes.length).toBe(0);
    const saved = await changeLock(api, review);
    expect(saved.action).toBe('remove');
    expect(saved.exclusive.ours).toBe(true);
    const cleared = await changeLock(api, saved);
    expect(cleared.action).toBe('create');
    expect(state.writes).toEqual([
      { path: prefix, body: { path: target.path } },
      { path: `${prefix}/91/unlock`, body: { force: false } },
    ]);
    expect(state.calls[0].path).toBe(`${prefix}?path=a%2Fb+%23.bin+`);
    for (const { path, options } of state.calls) {
      expect(path).not.toContain(connection.gitToken);
      expect(options).toMatchObject({
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      });
      const headers = new Headers(options.headers);
      expect(headers.get('authorization')).toBe(
        `Basic ${btoa('developer:fixture')}`,
      );
      expect(headers.get('private-token')).toBeNull();
      expect(headers.get('content-type')).toBe('application/vnd.git-lfs+json');
    }
  });
  it('never trusts the owner label or permits a forced unlock', async () => {
    const state = fixture();
    state.lock = locked;
    state.mine = false;
    const review = await reviewLocks(api, target);
    expect(review.exclusive.ours).toBe(false);
    await expect(changeLock(api, review)).rejects.toThrow();
    expect(state.writes).toHaveLength(0);
  });
  it.each([
    'head',
    'actor',
    'id',
    'owner',
    'project',
    'role',
    'path',
    'outage',
    'disabled',
    'html',
  ])('stops before a write when %s changes', async (problem) => {
    const state = fixture();
    state.lock = locked;
    const review = await reviewLocks(api, target);
    expect(review.action).toBe('remove');
    if (problem === 'head') state.head = 'c'.repeat(40);
    if (problem === 'actor') state.user.id++;
    if (problem === 'id') state.lock = { ...locked, id: '111' };
    if (problem === 'owner') state.mine = false;
    if (problem === 'project') state.projectId++;
    if (problem === 'role') state.role = 20;
    if (problem === 'path') state.rows = [standard(target.path)];
    if (problem === 'outage') state.graphFail = true;
    if (problem === 'disabled') state.enabled = false;
    if (problem === 'html') state.html = true;
    await expect(changeLock(api, review)).rejects.toMatchObject({
      key: 'files.lockChanged',
    });
    expect(state.writes).toHaveLength(0);
  });
  it('checks file attributes after the confirmation', async () => {
    const state = fixture();
    const review = await reviewLocks(api, target);
    state.attributes = '*.bin -lockable';
    await expect(changeLock(api, review)).rejects.toThrow();
    expect(state.writes).toHaveLength(0);
  });
  it.each([0, 409, 500])(
    'avoids an automatic retry or success claim when a write cannot be confirmed (%i)',
    async (status) => {
      const state = fixture();
      const review = await reviewLocks(api, target);
      state.apply = false;
      state.refuse = status;
      await expect(changeLock(api, review)).rejects.toMatchObject({
        key: status === 409 ? 'files.lockChanged' : 'files.lockUnverified',
      });
      expect(state.writes).toHaveLength(1);
    },
  );
});
