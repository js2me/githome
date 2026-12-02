import { createServer } from 'vite';
import { account, host, mockResponse, projectId } from './fixtures.mjs';

const port = Number(process.env.GITHOME_DEMO_PORT ?? 18434);
const origin = `http://127.0.0.1:${port}`;
const start = `/repository/${projectId}/analytics?account=${account}`;
const prefix = `/git-proxy/${host}/api/v4`;
const storage = {
  activeId: account,
  items: [{ id: account, provider: 'gitlab', gitlabUrl: `https://${host}`, gitToken: 'demo-only' }],
};
const server = await createServer({
  mode: 'analytics-demo',
  server: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{
    name: 'local-analytics-demo',
    enforce: 'pre',
    configureServer(devServer) {
      devServer.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', origin);
        if (url.pathname === '/') {
          response.writeHead(302, { Location: start }).end();
          return;
        }
        if (!/^\/(git|forge)-proxy\//.test(url.pathname)) return next();
        const { data, status = 200, headers } = url.pathname.startsWith(`${prefix}/`) && request.method === 'GET'
          ? mockResponse(url.pathname.slice(prefix.length), url.searchParams)
          : { status: 403, data: { message: 'Read-only demo. Real GitLab connections are disabled.' } };
        response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
        response.end(JSON.stringify(data));
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler() {
        return [{
          tag: 'script',
          injectTo: 'head-prepend',
          children: `
            localStorage.setItem('githome:connections', ${JSON.stringify(JSON.stringify(storage))});
            if (!localStorage.getItem('githome.language')) localStorage.setItem('githome.language', 'ru');
            if (!localStorage.getItem('githome:theme')) localStorage.setItem('githome:theme', 'dark');
          `,
        }];
      },
    },
  }],
});

await server.listen();
console.log(`GitHome analytics demo: ${origin}${start}`);
