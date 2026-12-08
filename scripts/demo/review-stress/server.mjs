import { createServer } from 'vite';
import { createReviewStressFixture } from '../../browser/review/perf/stress.mjs';

const port = Number(process.env.GITHOME_DEMO_PORT ?? 18435);
const origin = `http://127.0.0.1:${port}`;
const host = 'review-stress.gitlab.test';
const prefix = `/git-proxy/${host}`;
const start = '/repository/1/merge-requests/155';
const apiProject = '/api/v4/projects/1';
const apiMr = `${apiProject}/merge_requests/155`;
const project = {
  id: 1, name: 'Review stress', path: 'review-stress',
  name_with_namespace: 'Demo / Review stress', path_with_namespace: 'demo/review-stress',
  namespace: { id: 1, name: 'Demo', path: 'demo', kind: 'group' },
  default_branch: 'main', web_url: `https://${host}/demo/review-stress`,
};
const user = { id: 1, name: 'Reviewer', username: 'reviewer', state: 'active' };
const date = '2026-01-01T00:00:00Z';
const mr = {
  id: 155, iid: 155, project_id: 1, title: 'Diff stress test · 10 000 files',
  description: '500 changed lines and one open thread per file. All data is synthetic.',
  state: 'opened', draft: false, merge_status: 'can_be_merged', detailed_merge_status: 'mergeable',
  author: user, reviewers: [], assignees: [], labels: [], user_notes_count: 10_000,
  source_branch: 'stress', target_branch: 'main', created_at: date, updated_at: date,
  web_url: `${project.web_url}/-/merge_requests/155`,
  references: { short: '!155', full: 'demo/review-stress!155' },
};
const storage = {
  activeId: 'review-stress-demo',
  items: [{ id: 'review-stress-demo', provider: 'gitlab', gitlabUrl: `https://${host}`, gitToken: 'demo' }],
};
const fixture = createReviewStressFixture();
const getMockData = (path) => {
  if (path === '/api/v4/user') return user;
  if (path === '/api/v4/projects') return [project];
  if (path === apiProject) return project;
  if (path === `${apiProject}/merge_requests` || path === '/api/v4/merge_requests') return [mr];
  if (path === apiMr) return mr;
  if (path === `${apiMr}/approvals`) return { approved: false, approved_by: [], approvals_left: 0 };
  if (path === `${apiMr}/approval_state`) return { rules: [] };
  if (path === '/api/graphql') return { data: {} };
  return [];
};
const json = (response, status, data) => response
  .writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));

const server = await createServer({
  mode: 'review-stress-demo',
  server: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{
    name: 'local-review-stress-demo',
    enforce: 'pre',
    configureServer(devServer) {
      devServer.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', origin);
        if (url.pathname === '/') return response.writeHead(302, { Location: start }).end();
        if (!/^\/(git|forge)-proxy\//.test(url.pathname)) return next();
        if (!url.pathname.startsWith(`${prefix}/`)) {
          return json(response, 403, { message: 'Only the mock GitLab is available' });
        }
        const path = url.pathname.slice(prefix.length);
        if (request.method === 'POST' && path === '/api/graphql') return json(response, 200, { data: {} });
        if (request.method !== 'GET') return json(response, 405, { message: 'Read-only demo' });
        try {
          const page = fixture.paginate(url);
          if (page) return response.writeHead(page.status, { ...page.headers, 'Content-Type': page.contentType }).end(page.body);
        } catch {
          return json(response, 400, { message: 'Invalid pagination' });
        }
        return json(response, 200, getMockData(path));
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler() {
        return [{
          tag: 'script', injectTo: 'head-prepend',
          children: `localStorage.setItem('githome:connections', ${JSON.stringify(JSON.stringify(storage))});`,
        }];
      },
    },
  }],
});

await server.listen();
console.log(`GitHome review stress demo: ${origin}${start}`);
