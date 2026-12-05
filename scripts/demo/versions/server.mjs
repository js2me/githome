import { createServer } from 'vite';
import { commitDiff, configPath, demoCommit, nginxConfig } from './commits.mjs';
import { createDemoVersion, readPayload } from './create.mjs';
import { demoTagPipeline, demoTagPipelineJobs, tagPipelineGraphql } from './pipelines.mjs';
import { findDemoTags } from './tags.mjs';

const port = Number(process.env.GITHOME_DEMO_PORT ?? '18432');
const origin = `http://localhost:${port}`;
const host = 'gitlab.versions.demo.invalid';
const prefix = `/git-proxy/${host}/api/v4`;
const start = '/repository/77/tags-and-releases';
const projectPath = 'oneui/nginx';
const project = {
  id: 77, name: 'nginx', path_with_namespace: projectPath, default_branch: 'main',
  web_url: `${origin}/${projectPath}`,
  description: 'Демонстрационный репозиторий GitHome',
};
const user = { id: 9, name: 'Демо-пользователь', username: 'demo' };
const initialState = JSON.parse(process.env.GITHOME_VERSIONS_DEMO_STATE ?? 'null');
const tags = initialState?.tags ?? Array.from({ length: 84 }, (_, index) => ({
  name: index === 0 ? 'release/v2.4.0' : index < 24 ? `v2.3.${24 - index}` : `v2.2.${84 - index}`,
  protected: index < 3,
  message: index === 0 ? 'Стабильная версия nginx с обновлёнными настройками прокси' : null,
  created_at: new Date(Date.UTC(2026, 11, 5 - index)).toISOString(),
  commit: {
    short_id: (0xc88a300d + index * 997).toString(16),
    id: `${(0xc88a300d + index * 997).toString(16)}38b3adfee3a347cc65b6a52ebaeb2689`,
  },
}));
const releases = initialState?.releases ?? [
  ['nginx 2.4.0', '### Что нового\n\n- Обновили настройки обратного прокси.\n- Добавили проверку конфигурации перед перезагрузкой.\n\n`nginx -t` проверяет конфигурацию без перезапуска.'],
  ['nginx 2.3.23', 'Исправили повторную загрузку конфигурации.'],
  ['nginx 2.3.22', 'Обновили базовый образ.'],
].map(([name, description], index) => ({
  name, description, tag_name: tags[index].name, released_at: tags[index].created_at,
}));
const tagPipelines = tags.flatMap((tag, index) => index % 5 === 4 ? [] : [
  demoTagPipeline(tag, project, 5391885 + index, ['manual', 'manual', 'success', 'failed', 'running'][index % 5]),
]);
const storage = {
  activeId: 'demo-gitlab',
  items: [{ id: 'demo-gitlab', provider: 'gitlab', gitlabUrl: `https://${host}`, gitToken: 'demo' }],
};

function json(response, status, data, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  response.end(JSON.stringify(data));
}

const server = await createServer({
  mode: 'versions-demo',
  server: { host: 'localhost', port, strictPort: true },
  plugins: [{
    name: 'local-versions-demo',
    enforce: 'pre',
    configureServer(devServer) {
      devServer.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', origin);
        if (url.pathname === '/') {
          response.writeHead(302, { Location: start }).end();
          return;
        }
        const detail = url.pathname.match(/^\/oneui\/nginx\/-\/(tags|releases)\/([^/]+)$/);
        if (detail) {
          const items = detail[1] === 'tags' ? tags : releases;
          const item = items.find((entry) => encodeURIComponent(entry.tag_name ?? entry.name) === detail[2]);
          response.writeHead(item ? 200 : 404, { 'Content-Type': 'text/plain; charset=utf-8' })
            .end(item ? `${item.name}\n\n${item.description ?? item.message ?? ''}` : 'Демо-запись не найдена');
          return;
        }
        const pipelineDetail = url.pathname.match(/^\/oneui\/nginx\/-\/pipelines\/(\d+)$/);
        if (pipelineDetail) {
          const pipeline = tagPipelines.find((item) => item.id === Number(pipelineDetail[1]));
          response.writeHead(pipeline ? 200 : 404, { 'Content-Type': 'text/plain; charset=utf-8' })
            .end(pipeline ? `Пайплайн тега #${pipeline.id} · ${pipeline.ref} · ${pipeline.status}` : 'Демо-пайплайн не найден');
          return;
        }
        if (!/^\/(git|forge)-proxy\//.test(url.pathname)) return next();
        if (request.method === 'POST' && url.pathname === `/git-proxy/${host}/api/graphql`) {
          void readPayload(request).then((payload) => {
            json(response, 200, tagPipelineGraphql(payload));
          }).catch(() => json(response, 400, { message: 'Invalid demo payload' }));
          return;
        }
        if (!url.pathname.startsWith(prefix + '/')) {
          return json(response, 403, { message: 'Only the mock GitLab is available' });
        }
        const path = url.pathname.slice(prefix.length);
        if (request.method === 'POST' && ['/projects/77/repository/tags', '/projects/77/releases'].includes(path)) {
          void readPayload(request).then((payload) => {
            const [status, result] = createDemoVersion({
              path, payload, tags, releases, defaultBranch: project.default_branch,
            });
            json(response, status, result);
          }).catch(() => json(response, 400, { message: 'Invalid demo payload' }));
          return;
        }
        if (request.method !== 'GET') return json(response, 405, { message: 'Mock action not available' });
        if (path === '/user') return json(response, 200, user);
        if (path === '/projects/77') return json(response, 200, project);
        if (path === '/projects') return json(response, 200, [project]);
        if (path === '/projects/77/pipelines' && url.searchParams.get('scope') === 'tags') {
          const ref = url.searchParams.get('ref');
          const sha = url.searchParams.get('sha');
          return json(response, 200, tagPipelines.filter((pipeline) =>
            (!ref || ref === pipeline.ref) && (!sha || sha === pipeline.sha),
          ).slice(0, Number(url.searchParams.get('per_page')) || 20));
        }
        const pipelinePath = path.match(/^\/projects\/77\/pipelines\/(\d+)(?:\/(jobs))?$/);
        if (pipelinePath) {
          const pipeline = tagPipelines.find((item) => item.id === Number(pipelinePath[1]));
          if (!pipeline) return json(response, 404, { message: 'Pipeline not found' });
          return json(response, 200, pipelinePath[2] ? demoTagPipelineJobs(pipeline) : pipeline);
        }
        const tagPath = '/projects/77/repository/tags/';
        if (path.startsWith(tagPath)) {
          const tag = tags.find((entry) => encodeURIComponent(entry.name) === path.slice(tagPath.length));
          return json(response, tag ? 200 : 404, tag ?? { message: 'Tag not found' });
        }
        const items = path === '/projects/77/repository/tags' ? findDemoTags(tags, url.searchParams)
          : path === '/projects/77/releases' ? releases : null;
        if (items) {
          const perPage = Math.max(1, Number(url.searchParams.get('per_page')) || 20);
          const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
          return json(response, 200, items.slice((page - 1) * perPage, page * perPage), {
            'X-Next-Page': page * perPage < items.length ? String(page + 1) : '',
          });
        }
        const commitPath = path.match(/^\/projects\/77\/repository\/commits\/([a-f0-9]+)(\/diff)?$/i);
        if (commitPath) {
          const tag = tags.find(({ commit }) => commit.id === commitPath[1] || commit.short_id === commitPath[1]);
          if (!tag) return json(response, 404, { message: 'Commit not found' });
          return json(response, 200, commitPath[2] ? commitDiff : demoCommit(tag, user.name));
        }
        if (path === '/projects/77/repository/tree') {
          return json(response, 200, [{ id: tags[0].commit.id, name: configPath, path: configPath, type: 'blob' }]);
        }
        if (path === `/projects/77/repository/files/${configPath}/raw`) {
          response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(nginxConfig);
          return;
        }
        if (path === '/projects/77/repository/readme') {
          return json(response, 404, { message: 'No README in demo' });
        }
        if (/\/repository\/files\//.test(path)) return json(response, 404, { message: 'File not found' });
        return json(response, 200, []);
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
console.log(`GitHome versions demo: ${origin}${start}`);
