import { createHash } from 'node:crypto';
import { createFixture, host, projectId } from '../../discussion/fixture.mjs';

export const file = 'report.txt';
export const binary = 'assets/clip.bin';
export const feature = 'feature/report';
export const path = 'team/session';
export const revision = 'a'.repeat(40);
export const text = 'First\nSecond\nThird\nFourth\nFifth\n';
export const projectUrl = 'https://' + host + '/' + path;
const project = '/api/v4/projects/' + projectId;
const repository = project + '/repository';
const rules = project + '/protected_branches';
const target = '/files/' + encodeURIComponent(binary);
const sha = (content) => createHash('sha256').update(content).digest('hex');
const pointer = (content) =>
  'version https://git-lfs.github.com/spec/v1\noid sha256:' +
  sha(content) +
  '\nsize ' +
  content.length +
  '\n';
const branch = (name, properties = {}) => ({
  name,
  default: name === 'main',
  protected: false,
  merged: false,
  can_push: true,
  commit: {
    id: revision,
    short_id: revision.slice(0, 8),
    title: 'Open report',
    author_name: 'Test developer',
    committed_date: '2026-12-03T00:00:00Z',
  },
  ...properties,
});
const rule = (name, id) => ({
  name,
  id,
  push_access_levels: [{ access_level: 40 }],
  merge_access_levels: [{ access_level: 40 }],
  allow_force_push: false,
});
const json = (req, value, status = 200) =>
  req.respond({ status, contentType: 'application/json', body: JSON.stringify(value) });
const raw = (req, body, headers = {}) =>
  req.respond({ status: 200, contentType: 'text/plain', body, headers });
export function createSafetyFixture() {
  const fallback = createFixture();
  const state = {
    errors: [],
    writes: [],
    deletes: [],
    badBranch: '',
    headers: true,
    snapshots: 0,
    content: text,
    attrs: '*.bin filter=lfs merge=lfs diff=lfs -text',
    asset: Buffer.from('sample'),
    last: 'f'.repeat(40),
    rules: [{ ...rule('release/*', 10), inherited: true }],
    branches: [
      branch('main', { protected: true }),
      branch(feature),
      branch('release/next', { protected: true, merged: true }),
      branch('done/a', { merged: true }),
      branch('done/b', { merged: true }),
    ],
    async handle(req) {
      const url = new URL(req.url());
      const key = url.pathname.replace('/git-proxy/' + host, '');
      const method = req.method();
      if (key === '/api/graphql') {
        const payload = JSON.parse(req.postData());
        if (payload.query.includes('FileMergeRequests'))
          return json(req, {
            data: {
              project: { mergeRequests: { count: 0, nodes: [], pageInfo: { hasNextPage: false } } },
            },
          });
        return fallback.handle(req);
      }
      if (key === project && method === 'GET')
        return json(req, {
          id: projectId,
          name: 'Session',
          path: 'session',
          name_with_namespace: 'team / Session',
          path_with_namespace: path,
          default_branch: 'main',
          web_url: projectUrl,
          lfs_enabled: true,
          namespace: { id: 100, name: 'team', path: 'team', kind: 'group' },
          permissions: { project_access: { access_level: 40 } },
        });
      if (key === rules) {
        if (method === 'GET') return json(req, state.rules);
        if (method === 'POST') {
          const body = JSON.parse(req.postData());
          state.writes.push(body);
          const created = rule(body.name, 11);
          state.rules.push(created);
          state.branches.find((item) => item.name === body.name).protected = true;
          return json(req, created, 201);
        }
      }
      if (key.startsWith(rules + '/') && method === 'DELETE') {
        const name = decodeURIComponent(key.slice(rules.length + 1));
        state.writes.push({ removeProtection: name });
        state.rules = state.rules.filter((item) => item.name !== name);
        state.branches.find((item) => item.name === name).protected = false;
        return req.respond({ status: 204 });
      }
      if (key === repository + '/branches' && method === 'GET') return json(req, state.branches);
      if (key.startsWith(repository + '/branches/')) {
        const name = decodeURIComponent(key.split('/branches/')[1]);
        const row = state.branches.find((item) => item.name === name);
        if (!row) return json(req, {}, 404);
        if (method === 'GET') return json(req, row);
        if (method === 'DELETE') {
          if (state.badBranch === name) return json(req, {}, 403);
          state.deletes.push(name);
          state.branches = state.branches.filter((item) => item !== row);
          return req.respond({ status: 204 });
        }
      }
      if (key === repository + '/tree')
        return json(
          req,
          [file, binary].map((name) => ({ name, path: name, type: 'blob' })),
        );
      if (key === repository + '/commits' && method === 'GET')
        return json(req, [state.branches[0].commit]);
      if (key === repository + target && method === 'PUT') {
        const body = JSON.parse(req.postData());
        state.writes.push(body);
        state.asset = Buffer.from(body.content, 'base64');
        state.last = 'e'.repeat(40);
        return json(req, { file_path: binary, branch: body.branch });
      }
      if (method === 'GET' && key.startsWith(repository + '/files/')) {
        if (key.endsWith('.gitattributes/raw')) {
          if (url.searchParams.get('ref') !== revision) state.errors.push('not pinned');
          if (!key.endsWith('/.gitattributes/raw')) return json(req, {}, 404);
          return raw(req, state.attrs);
        }
        const asset = key.startsWith(repository + target);
        if (key.endsWith('/raw')) {
          const headers = state.headers
            ? { 'X-Gitlab-Commit-Id': revision, 'X-Gitlab-Last-Commit-Id': state.last }
            : {};
          return raw(
            req,
            asset ? (url.searchParams.has('lfs') ? state.asset : pointer(state.asset)) : text,
            headers,
          );
        }
        state.snapshots++;
        return json(req, {
          content: Buffer.from(asset ? pointer(state.asset) : state.content).toString('base64'),
          commit_id: revision,
          last_commit_id: state.last,
        });
      }
      if (key === project + '/pipelines' || key === project + '/merge_requests')
        return json(req, []);
      if (method !== 'GET' && key !== '/api/v4/markdown') {
        state.errors.push(method + ' ' + key);
        return json(req, {}, 405);
      }
      return fallback.handle(req);
    },
  };
  return state;
}
