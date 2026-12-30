import { host, projectId } from '../../discussion/fixture.mjs';
import { binary, createSafetyFixture, path, revision } from '../safety/fixture.mjs';

const repo = '/api/v4/projects/' + projectId + '/repository';
const projectIdPath = '/api/v4/projects/' + encodeURIComponent(path);
const gid = 'gid://gitlab/Project/' + projectId;
const root = '/' + path + '.git/info/lfs/locks';
const actor = { id: 21, username: 'julia', name: 'Julia' };
const when = '2026-12-04T16:00:00Z';
export const lock = { id: '621', path: binary, owner: { name: actor.username }, locked_at: when };
export const pathLock = (name, id = '12') => ({
  id: 'gid://gitlab/PathLock/' + id,
  path: name,
  createdAt: when,
  user: { id: 'gid://gitlab/User/44', name: 'Daniel', username: 'daniel' },
});
const json = (req, data, status = 200, mediaType = 'application/json') =>
  req.respond({ status, contentType: mediaType, body: JSON.stringify(data) });
const type = 'application/vnd.git-lfs+json';
const lfs = (req, data, status = 200) => json(req, data, status, type);

export function lockFixture() {
  const base = createSafetyFixture();
  base.attrs = '*.bin filter=lfs diff=lfs merge=lfs -text lockable';
  const state = {
    rows: [pathLock('assets')],
    owned: false,
    lock: null,
    disabled: false,
    denied: false,
    writes: [],
    requests: 0,
    errors: base.errors,
    async handle(req) {
      const url = new URL(req.url());
      const key = url.pathname.replace('/git-proxy/' + host, '');
      const method = req.method();
      if (key === projectIdPath && method === 'GET')
        return json(req, {
          id: projectId,
          path_with_namespace: path,
          default_branch: 'main',
          lfs_enabled: !state.disabled,
          permissions: { project_access: { access_level: 40 } },
        });
      if (key === '/api/v4/user') return json(req, actor);
      if (key === repo + '/tree') {
        return json(
          req,
          url.searchParams.has('path')
            ? [{ name: 'clip.bin', path: binary, type: 'blob' }]
            : [{ name: 'assets', path: 'assets', type: 'tree' }],
        );
      }
      if (key === repo + '/files/' + encodeURIComponent(binary) && method === 'HEAD')
        return req.respond({ status: 200, headers: { 'X-Gitlab-Commit-Id': revision } });
      if (key === '/api/graphql') {
        const { query, variables } = JSON.parse(req.postData());
        if (query.includes('RepositoryLockAccess'))
          return json(req, {
            data: { project: { id: gid, userPermissions: { readPathLocks: !state.denied } } },
          });
        if (query.includes('RepositoryPathLocks')) {
          if (!['assets', binary].includes(variables.path) || variables.project !== path)
            state.errors.push('invalid path lock query');
          return json(req, {
            data: {
              project: {
                id: gid,
                pathLocks: { nodes: state.rows, pageInfo: { hasNextPage: false } },
              },
            },
          });
        }
      }
      if (key.startsWith(root)) {
        state.requests++;
        if (
          req.headers().authorization !==
            'Basic ' + Buffer.from('julia:fixture').toString('base64') ||
          req.headers()['private-token'] ||
          req.headers()['content-type'] !== type ||
          url.href.includes('fixture')
        )
          state.errors.push('invalid credentials or media type');
        if (method === 'GET' && key === root && url.searchParams.get('path') === binary)
          return lfs(req, { locks: state.lock ? [state.lock] : [] });
        if (method === 'POST' && key === root + '/verify')
          return lfs(req, {
            ours: state.owned ? [state.lock] : [],
            theirs: state.owned ? [] : [state.lock],
          });
        if (method === 'POST' && key === root) {
          state.writes.push(JSON.parse(req.postData()));
          state.lock = lock;
          state.owned = true;
          return lfs(req, { lock }, 201);
        }
        if (method === 'POST' && key === root + '/621/unlock') {
          state.writes.push(JSON.parse(req.postData()));
          state.lock = null;
          state.owned = false;
          return lfs(req, { lock });
        }
        state.errors.push(method + ' ' + key);
        return json(req, {}, 405);
      }
      return base.handle(req);
    },
  };
  return state;
}
