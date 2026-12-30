import { createHash } from 'node:crypto';
import { vi } from 'vitest';
import type { KeyScope } from '../contracts';
import type { WireKey } from '../public';

export function scope(): KeyScope {
  return {
    connection: {
      id: 'a',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://git.example.org',
    },
    id: 77,
    fullPath: 'team/project',
  };
}
export function wire(id: number): WireKey {
  const raw = Buffer.concat([
    Buffer.from('\0\0\0\x0bssh-ed25519\0\0\0\x20'),
    Buffer.alloc(32, id),
  ]);
  return {
    id,
    title: `key ${id}`,
    key: `ssh-ed25519 ${raw.toString('base64')} node-${id}`,
    can_push: false,
    fingerprint_sha256: createHash('sha256')
      .update(raw)
      .digest('base64')
      .slice(0, -1),
    created_at: '2026-03-08T10:00:00Z',
    last_used_at: null,
    expires_at: null,
    usage_type: 'auth_and_signing',
  };
}
export const signal = new AbortController().signal;
export const valid = () => true;
export function fixture() {
  const project = scope();
  const original = wire(1);
  const source = { ...wire(9), can_push: true };
  const state = {
    project,
    original,
    source,
    keys: [original],
    admin: true,
    archived: false,
    marked: false,
    actor: 8,
    path: project.fullPath,
    id: project.id,
    grants: ['main'],
    deniedProtection: false,
    detailChange: false,
    readonlyTitle: false,
    keepExisting: false,
    status: 0,
    lost: false,
    missing: false,
    repeat: false,
  };
  const writes: {
    path: string;
    method: string;
    body: unknown;
    date: string | null;
  }[] = [];
  function read(path: string, url: URL) {
    if (
      path === '/projects/88' ||
      decodeURIComponent(path) === '/projects/team/tools'
    )
      return Response.json({ id: 88, path_with_namespace: 'team/tools' });
    if (path === '/projects/77/protected_branches')
      return state.deniedProtection
        ? Response.json({}, { status: 403 })
        : Response.json(
            state.grants.map((name) => ({
              name,
              push_access_levels: [{ deploy_key_id: 1 }],
            })),
          );
    if (path === '/projects/88/deploy_keys')
      return Response.json([state.source]);
    if (path === '/projects/77/deploy_keys') {
      const page = Number(url.searchParams.get('page'));
      if (page === 1 && state.keys.length > 1)
        return Response.json(state.keys.slice(0, 1), {
          headers: { 'X-Next-Page': '2' },
        });
      return Response.json(
        state.keys.slice(page === 2 && !state.repeat ? 1 : 0),
      );
    }
    if (path === '/projects/77/deploy_keys/1')
      return Response.json(
        {
          ...state.original,
          ...(state.detailChange && { title: 'Replacement' }),
        },
        { headers: { Date: 'Sat, 12 Dec 2026 12:00:00 GMT' } },
      );
    return Response.json({}, { status: 404 });
  }
  function identity(name: string) {
    const other = name === 'team/tools';
    const id = other ? 88 : state.id;
    return Response.json({
      data: {
        currentUser: { id: `gid://gitlab/User/${state.actor}` },
        project: {
          id: `gid://gitlab/Project/${id}`,
          fullPath: other ? 'team/tools' : state.path,
          archived: state.archived,
          markedForDeletion: state.marked,
          userPermissions: { adminProject: state.admin },
        },
      },
    });
  }
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input, 'http://localhost');
    const path = url.pathname
      .replace('/git-proxy/git.example.org', '')
      .replace(/^\/api\/v4/, '');
    const body = init.body && JSON.parse(String(init.body));
    const method = init.method ?? 'GET';
    if (path === '/api/graphql') return identity(body.variables.path);
    if (method === 'GET') return read(path, url);
    writes.push({
      method,
      path,
      body,
      date: new Headers(init.headers).get('If-Unmodified-Since'),
    });
    if (state.lost) throw Error('connection interrupted');
    if (state.status)
      return Response.json(
        { secret: 'Never display this' },
        { status: state.status },
      );
    if (method === 'POST' && path.endsWith('/enable')) {
      state.keys.push({ ...state.source, can_push: false });
      return Response.json({ id: 9 }, { status: 201 });
    }
    if (method === 'POST') {
      const key = {
        ...wire(3),
        ...body,
        ...(state.keepExisting && { title: 'Shared', expires_at: null }),
      };
      if (!state.missing) state.keys.push(key);
      return Response.json(key, { status: 201 });
    }
    if (method === 'DELETE') {
      if (!state.missing) state.keys = [];
      return new Response(null, { status: 204 });
    }
    if (method === 'PUT') {
      if (state.readonlyTitle) delete body.title;
      Object.assign(state.original, body);
      return Response.json(state.original);
    }
    throw Error('unexpected operation');
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, state, writes, project };
}
