import { createServer } from 'vite';
import { host, mockGitlab, start } from './fixture.mjs';

const port = Number(process.env.GITHOME_DEMO_PORT ?? 18433);
const origin = `http://127.0.0.1:${port}`;
const connection = {
  id: 'navigation-demo',
  provider: 'gitlab',
  gitlabUrl: `https://${host}`,
  gitToken: 'demo',
};
const storage = { activeId: connection.id, items: [connection] };

export const server = await createServer({
  mode: 'navigation-demo',
  server: { host: '127.0.0.1', port: port || 18433, strictPort: port !== 0 },
  plugins: [{
    name: 'local-navigation-demo',
    enforce: 'pre',
    configureServer(devServer) {
      devServer.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', origin);
        if (url.pathname === '/') return response.writeHead(302, { Location: start }).end();
        if (!/^\/(git|forge)-proxy\//.test(url.pathname)) return next();
        if (!url.pathname.startsWith(`/git-proxy/${host}/`)) {
          return response.writeHead(403).end('Only the mock GitLab is available');
        }
        return mockGitlab(request, response, url);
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
          `,
        }];
      },
    },
  }],
});

await server.listen();
console.log(`GitHome code navigation demo: http://127.0.0.1:${server.httpServer.address().port}${start}`);
