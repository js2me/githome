import { createFixture, host, projectId } from '../../discussion/fixture.mjs';

export const file = 'session.ts';
export const branch = 'feature/remember-session';
export const second = 'pi-daily';
export const longFile = 'user profile.ts';
export const content = '# Ignore build output\n/dist/\n.env.local\n';
const project = '/api/v4/projects/' + projectId;
const repo = project + '/repository';
const age = (days) => new Date(Date.now() - days * 86400000).toISOString();
const commit = {
  id: 'abc1'.repeat(10),
  author_name: 'Example Developer',
  committed_date: age(0),
  title: 'Keep the session after reloading',
  short_id: 'abc1abc1',
};
const branches = [
  { name: 'main', default: true, protected: true, commit: { ...commit, committed_date: age(1) } },
  { name: branch, commit },
  {
    name: second,
    merged: true,
    commit: { ...commit, title: 'Update the chart', committed_date: age(180) },
  },
  ...Array.from({ length: 94 }, (_, i) => ({
    name: 'old/topic-' + i,
    commit: { ...commit, title: 'Update the settings', committed_date: age(100 + i) },
  })),
].map((row) => ({ ...row, can_push: true }));
const request = {
  id: 81,
  iid: 7,
  title: 'Remember session across reloads',
  state: 'opened',
  source_project_id: projectId,
  target_project_id: projectId,
  source_branch: branch,
  target_branch: 'main',
};
const pipelines = [
  { id: 1234, project_id: projectId, ref: branch, sha: commit.id, status: 'success' },
  { id: 1233, project_id: projectId, ref: 'main', sha: commit.id, status: 'running' },
  { id: 400, project_id: projectId, ref: second, sha: commit.id, status: 'failed' },
];
const send = (request, data, status = 200, headers = {}) =>
  request.respond({
    status,
    contentType: 'application/json',
    body: JSON.stringify(data),
    headers,
  });
export function createActivityFixture() {
  const base = createFixture();
  const server = {
    pages: [],
    queries: [],
    templates: [],
    writes: [],
    errors: [],
    failNext: false,
    delayed: Promise.withResolvers(),
    async handle(req) {
      const url = new URL(req.url());
      const path = url.pathname.replace('/git-proxy/' + host, '');
      const params = Object.fromEntries(url.searchParams);
      if (path === '/api/graphql') {
        const { query, variables } = JSON.parse(req.postData());
        if (!query.includes('FileMergeRequests')) return base.handle(req);
        server.queries.push(variables);
        if (server.failNext) {
          server.failNext = false;
          return send(req, {}, 503);
        }
        const note = {
          iid: '7',
          title: request.title,
          sourceBranch: branch,
          targetBranch: 'main',
          author: { username: 'reviewer' },
        };
        const matches = variables.target === 'main' && [file, longFile].includes(variables.path);
        const items = !matches
          ? []
          : variables.after
            ? [{ ...note, iid: '27', title: 'Use a shorter session token', sourceBranch: second }]
            : [note];
        return send(req, {
          data: {
            project: {
              mergeRequests: {
                count: matches ? 2 : 0,
                nodes: items,
                pageInfo: { hasNextPage: matches && !variables.after, endCursor: 'next' },
              },
            },
          },
        });
      }
      if (req.method() !== 'GET') {
        if (path === '/api/v4/markdown' || path.endsWith('/merge_requests/7/notes'))
          return base.handle(req);
        if (path === repo + '/commits' && req.method() === 'POST') {
          server.writes.push(JSON.parse(req.postData()));
          return send(req, commit, 201);
        }
        server.errors.push(req.method() + ' ' + path);
        return send(req, {}, 405);
      }
      if (path === repo + '/branches') return send(req, branches);
      if (path === repo + '/branches/main') return send(req, branches[0]);
      if (path === repo + '/tree')
        return send(
          req,
          [file, longFile].map((name) => ({ name, path: name, type: 'blob' })),
        );
      if (path === repo + '/commits') return send(req, [commit]);
      if (path.startsWith(repo + '/files/') && path.endsWith('/raw')) {
        return req.respond({
          status: 200,
          contentType: 'text/plain',
          body: 'export const session = loadSession();\n',
        });
      }
      if (path === project + '/pipelines' && params.scope === 'branches') {
        server.pages.push(['pipelines', params]);
        return send(req, pipelines);
      }
      if (path === project + '/merge_requests' && params.target_branch) {
        server.pages.push(['requests', params]);
        return params.page === '1'
          ? send(
              req,
              [{ ...request, id: 82, iid: 8, source_project_id: 4, source_branch: second }],
              200,
              { 'X-Next-Page': '2' },
            )
          : send(req, [request]);
      }
      if (path.startsWith(project + '/templates/')) {
        server.templates.push(url.pathname + url.search);
        if (path.endsWith('/gitignores'))
          return send(req, [
            { name: 'Node', key: 'Node' },
            { name: 'Node', key: 'Node', source_template_project_id: 12 },
          ]);
        if (path.endsWith('/gitignores/Node') && params.source_template_project_id === '12')
          return send(req, { content });
        if (path.endsWith('/gitignores/Node')) {
          await server.delayed.promise;
          // Switching templates aborts the first HTTP request in Chromium.
          return send(req, { content: 'Do not insert stale content' }).catch((error) => {
            if (!/Invalid InterceptionId/i.test(error.message)) throw error;
          });
        }
        if (path.endsWith('/licenses')) return send(req, [{ name: 'MIT License', key: 'mit' }]);
        if (path.endsWith('/licenses/mit')) return send(req, {}, 503);
        return send(req, []);
      }
      return base.handle(req);
    },
  };
  return server;
}
