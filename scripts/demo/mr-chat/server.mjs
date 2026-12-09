import { createServer } from 'vite';
import { createFixture, host, iid, projectId } from '../../browser/discussion/fixture.mjs';
import { installDemo } from './codex.mjs';

const port = Number(process.env.GITHOME_DEMO_PORT ?? '18431');
const origin = `http://127.0.0.1:${port}`;
const start = `/repository/${projectId}/merge-requests/${iid}`;
const prefix = `/git-proxy/${host}/`;
const fixture = createFixture();
const revisions = {
  'current-head': 'a'.repeat(40),
  'current-base': 'b'.repeat(40),
  'current-start': 'b'.repeat(40),
  'older-head': 'c'.repeat(40),
  'older-base': 'd'.repeat(40),
  'older-start': 'd'.repeat(40),
};

async function mockRequest(request, response, url) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 100_000) {
      response.writeHead(413).end();
      return;
    }
    chunks.push(chunk);
  }
  const ref = Object.keys(revisions).find(key => revisions[key] === url.searchParams.get('ref'));
  if (ref) url.searchParams.set('ref', ref);
  await fixture.handle({
    url: () => url.href,
    method: () => request.method,
    postData: () => Buffer.concat(chunks).toString(),
    respond: ({ status, contentType, body }) =>
      response.writeHead(status, { 'Content-Type': contentType }).end(
        body.replace(/current-(?:head|base|start)|older-(?:head|base|start)/g,
          (revision) => revisions[revision]),
      ),
  });
}

const server = await createServer({
  mode: 'mr-chat-demo',
  server: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{
    name: 'local-mr-chat-demo',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', origin);
        if (url.pathname === '/') {
          response.writeHead(302, { Location: start }).end();
          return;
        }
        if (!/^\/(git|forge)-proxy\//.test(url.pathname)) return next();
        if (!url.pathname.startsWith(prefix)) {
          response.writeHead(403).end('Only the mock GitLab is available');
          return;
        }
        void mockRequest(request, response, url).catch(() => {
          if (!response.headersSent) response.writeHead(400);
          response.end('Invalid mock request');
        });
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler() {
        return [{
          tag: 'script',
          injectTo: 'head-prepend',
          children: `(${installDemo.toString()})(${JSON.stringify(host)})`,
        }];
      },
    },
  }],
});
await server.listen();
console.log(`GitHome MR chat demo: ${origin}${start}`);
