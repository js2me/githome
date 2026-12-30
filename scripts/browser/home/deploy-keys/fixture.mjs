import { createHash } from 'node:crypto';
export const host = 'deploy-keys.example.test';
export const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  web_url: 'https://' + host + '/platform/portal',
  visibility: 'private',
  merge_method: 'merge',
  default_branch: 'main',
};
const source = { ...project, id: 88, path: 'tools', path_with_namespace: 'platform/tools' };
export const endpoint = '/projects/77/deploy_keys';
export const date = 'Tue, 15 Dec 2026 10:12:00 GMT';

export function wire(id, title, can_push = false) {
  const blob = Buffer.concat([
    Buffer.from('\0\0\0\x0bssh-ed25519\0\0\0\x20'),
    Buffer.alloc(32, id),
  ]);
  return {
    id,
    title,
    key: 'ssh-ed25519 ' + blob.toString('base64') + ' fixture-comment',
    fingerprint_sha256: createHash('sha256').update(blob).digest('base64').slice(0, -1),
    usage_type: 'auth_and_signing',
    created_at: '2026-05-03T17:10:00Z',
    last_used_at: id === 1 ? '2026-11-18T12:04:00Z' : null,
    expires_at: null,
    can_push,
  };
}
export const state = {
  admin: true,
  failed: false,
  gate: undefined,
  ignoreTitle: false,
  branches: ['release/*', 'production'],
  writes: [],
  keys: [
    wire(1, 'Release pipeline', true),
    { ...wire(2, 'Build cache'), expires_at: '2099-02-14T10:00:00Z' },
    { ...wire(3, 'Legacy runner'), expires_at: '2026-01-01T00:00:00Z' },
  ],
  other: wire(8, 'Docs mirror', true),
};
const access = (project) => {
  const subject = {
    id: 'gid://gitlab/Project/' + project.id,
    fullPath: project.path_with_namespace,
    markedForDeletion: false,
    archived: false,
    isSelfDeletionScheduled: false,
    isSelfDeletionInProgress: false,
    userPermissions: {
      edit: state.admin,
      adminProject: state.admin,
      delete: true,
      rename: true,
      visibility: true,
      administrator: false,
    },
    maxAccessLevel: { integerValue: 40 },
  };
  return { data: { subject, project: subject, currentUser: { id: 'gid://gitlab/User/42' } } };
};
export async function respond(request) {
  const url = new URL(request.url());
  const path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
  const method = request.method();
  const json = (data, status = 200, headers = {}) =>
    request.respond({
      status,
      headers,
      contentType: 'application/json',
      body: status === 204 ? '' : JSON.stringify(data),
    });
  const body = JSON.parse(request.postData() || '{}');
  if (url.pathname.endsWith('/api/graphql'))
    return json(access(body.variables?.path === source.path_with_namespace ? source : project));
  if (path === '/user') return json({ id: 42, username: 'tester', name: 'Tester' });
  if (path === '/markdown') return json({ html: '' });
  const id = Number(path.split('/').at(-1));
  const key = state.keys.find((item) => item.id === id);
  if (method === 'GET') {
    if (path === '/projects/77') return json(project);
    if (path === '/projects/88' || path === '/projects/platform/tools') return json(source);
    if (path.endsWith('projects')) return json([project]);
    if (path === '/projects/77/protected_branches')
      return json(
        state.branches.map((name, index) => ({
          id: 11 + index,
          name,
          push_access_levels: [{ deploy_key_id: 1 }],
        })),
      );
    if (path === '/projects/88/deploy_keys')
      return json([state.other, state.keys[0], state.keys[2]]);
    if (path === endpoint) {
      if (url.searchParams.get('page') === '2') return json(state.keys.slice(2));
      return json(state.keys.slice(0, 2), 200, { 'X-Next-Page': '2' });
    }
    if (path.startsWith(endpoint + '/') && key) return json(key, 200, { Date: date });
    return json([]);
  }
  state.writes.push([method, path, body, request.headers()['if-unmodified-since']]);
  if (state.gate) await state.gate.promise;
  if (state.failed) return json({ message: 'fixture-private-detail' }, 502);
  if (method === 'POST' && path === endpoint) {
    const added = { ...wire(5, 'Builder'), ...body };
    state.keys.push(added);
    return json(added, 201);
  }
  if (method === 'POST' && path === endpoint + '/8/enable') {
    state.keys.push({ ...state.other, can_push: false });
    return json({ id: state.other.id }, 201);
  }
  if (method === 'PUT' && key) {
    const patch = { ...body };
    if (state.ignoreTitle) delete patch.title;
    return json(Object.assign(key, patch));
  }
  if (method === 'DELETE' && key) {
    state.keys = state.keys.filter((k) => k.id !== key.id);
    return json(null, 204);
  }
  return json({}, 404);
}
