import { createServer } from 'vite';
import { mockIssuesRequest } from './issues-api.mjs';
import { host } from './issues-fixtures.mjs';
import { createIssuesState } from './issues-state.mjs';

const port = Number(process.env.GITHOME_DEMO_PORT ?? '18428');
const origin = `http://127.0.0.1:${port}`;
const prefix = `/git-proxy/${host}`;
const storage = {
  activeId: 'demo-gitlab',
  items: [{ id: 'demo-gitlab', provider: 'gitlab', gitlabUrl: `https://${host}`, gitToken: 'demo' }],
};
const state = createIssuesState();

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(value === undefined ? undefined : JSON.stringify(value));
}

async function readJson(request) {
  if (!request.headers['content-type']?.includes('application/json')) {
    request.resume();
    return {};
  }
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 2_000_000) throw new Error('Body too large');
  }
  return text ? JSON.parse(text) : {};
}

const demoPlugin = {
  name: 'local-issues-demo',
  enforce: 'pre',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const url = new URL(request.url ?? '/', origin);
      if (url.pathname === '/') {
        response.writeHead(302, { Location: '/repository/77/issues' });
        response.end();
        return;
      }
      if (url.pathname === '/demo-issue-image.svg') {
        response.writeHead(200, { 'Content-Type': 'image/svg+xml' });
        response.end('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="70"><rect width="120" height="70" rx="8" fill="#1967d2"/><text x="25" y="40" fill="white">GitHome</text></svg>');
        return;
      }
      if (url.pathname.startsWith('/git-proxy/') || url.pathname.startsWith('/forge-proxy/')) {
        if (!url.pathname.startsWith(`${prefix}/`)) {
          json(response, 403, { message: 'Only the mock GitLab is available in this demo' });
          return;
        }
        const mockUrl = new URL(url.pathname.slice(prefix.length) + url.search, origin);
        if (!mockUrl.pathname.startsWith('/api/v4/')) {
          json(response, 404, { message: 'Mock endpoint not found' });
          return;
        }
        void readJson(request).then(async (body) => {
          const result = await mockIssuesRequest(state, request.method, mockUrl, body, response);
          if (result === null) json(response, 404, { message: 'Mock resource not found or action unavailable' });
          else json(response, result === undefined ? 204 : 200, result);
        }).catch(() => json(response, 400, { message: 'Invalid mock request' }));
        return;
      }
      next();
    });
  },
  transformIndexHtml: {
    order: 'pre',
    handler() {
      return [{
        tag: 'script',
        injectTo: 'head-prepend',
        children: `localStorage.setItem('githome:connections', ${JSON.stringify(JSON.stringify(storage))}); if (!localStorage.getItem('githome.language')) localStorage.setItem('githome.language', 'ru');`,
      }];
    },
  },
};
const server = await createServer({
  mode: 'issues-demo',
  plugins: [demoPlugin],
  server: { host: '127.0.0.1', port, strictPort: true },
});
await server.listen();
console.log(`GitHome issues demo: ${origin}/repository/77/issues`);
