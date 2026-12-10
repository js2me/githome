import { createServer } from 'vite';
import { host, mockEnvironments, projectId } from './environments-fixtures.mjs';
import { mockPipelines } from './pipelines/fixtures.mjs';

const pipelineDemo = process.argv.includes('--pipelines');
const port = Number(process.env.GITHOME_DEMO_PORT ?? (pipelineDemo ? '18438' : '18430'));
const origin = `http://127.0.0.1:${port}`;
const start = `/repository/${projectId}/${pipelineDemo ? 'pipelines' : 'environments'}`;
const prefix = `/git-proxy/${host}`;
const storage = {
  activeId: 'demo-gitlab',
  items: [{ id: 'demo-gitlab', provider: 'gitlab', gitlabUrl: `https://${host}`, gitToken: 'demo' }],
};

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

async function readBody(request) {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 100_000) throw new Error('Body too large');
  }
  return text ? JSON.parse(text) : {};
}

const server = await createServer({
  mode: pipelineDemo ? 'pipelines-demo' : 'environments-demo',
  server: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{
    name: 'local-environments-demo',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', origin);
        if (url.pathname === '/') {
          response.writeHead(302, { Location: start }).end();
          return;
        }
        if (/^\/preview\/\d+$/.test(url.pathname)) {
          response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
            .end('<meta charset="utf-8"><title>GitHome Demo</title><h1>Тестовый стенд GitHome</h1><p>Это локальная заглушка развёрнутого приложения.</p>');
          return;
        }
        if (/^\/mock-gitlab\/(deployments|commits|refs|users|jobs)\/[^/]+$/.test(url.pathname)) {
          response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
            .end('<meta charset="utf-8"><title>GitLab Mock</title><h1>Тестовая страница GitLab</h1><p>В демо данные коммитов, пользователей и деплоев вымышлены.</p><a href="/">Окружения</a>');
          return;
        }
        if (!/^\/(git|forge)-proxy\//.test(url.pathname)) return next();
        if (!url.pathname.startsWith(prefix + '/')) {
          send(response, 403, { message: 'Only the local mock GitLab is available' });
          return;
        }
        const endpoint = new URL(origin);
        endpoint.pathname = url.pathname.slice(prefix.length);
        endpoint.search = url.search;
        void readBody(request).then((body) => {
          const pipelineResult = pipelineDemo
            ? mockPipelines(request.method, endpoint, body, response)
            : undefined;
          const result = pipelineResult === undefined
            ? mockEnvironments(request.method, endpoint, body, response)
            : pipelineResult;
          if (typeof result === 'string') {
            response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(result);
          } else send(response, result === null ? 404 : response.statusCode, result);
        }).catch(() => send(response, 400, { message: 'Invalid demo request' }));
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
  }],
});
await server.listen();
console.log(`GitHome ${pipelineDemo ? 'pipelines' : 'environments'} demo: ${origin}${start}`);
