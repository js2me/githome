import { createServer } from 'vite';

const port = 18433;
const origin = `http://127.0.0.1:${port}`;
const host = 'gitlab.files.demo.invalid';
const file = 'src/app/model/ui-store.ts';
const start = `/repository/77/files?branch=main&file=${encodeURIComponent(file)}`;
const project = {
  id: 77, name: 'GitHome Demo', path_with_namespace: 'demo/githome',
  default_branch: 'main', web_url: `${origin}/demo/githome`,
};
const user = { id: 1, name: 'Демо-пользователь', username: 'demo' };
const commit = {
  id: 'a'.repeat(40), short_id: 'aaaaaaaa', title: 'Add file viewer',
  message: 'Add file viewer', author_name: user.name, created_at: '2026-12-08T10:00:00Z',
};
const branch = { name: 'main', default: true, commit };
const mr = {
  id: 61, iid: 61, project_id: project.id, source_project_id: project.id,
  title: 'Обновить панель файла', description: 'Пример MR для проверки глобального поиска.',
  web_url: `${origin}/demo/githome/-/merge_requests/61`,
  state: 'opened', source_branch: 'main', target_branch: 'main',
  sha: commit.id, diff_refs: { head_sha: commit.id, base_sha: 'b'.repeat(40), start_sha: 'b'.repeat(40) },
  author: user, created_at: commit.created_at, updated_at: commit.created_at,
};

const files = new Map([
  ['.claude/settings.json', '{\n  "theme": "dark"\n}\n'],
  ['deploy/nginx.conf', 'server {\n  listen 8080;\n  root /srv/githome;\n}\n'],
  ['design/toolbar.md', '# Панель файла\n\n- Найти в файле\n- Копировать путь, имя, содержимое или ссылку\n'],
  ['scripts/dev.sh', '#!/bin/sh\npnpm dev\n'],
  ['src/app/index.ts', "export { UiStore } from './model/ui-store';\n"],
  [file, [
    "import { makeAutoObservable } from 'mobx';",
    '',
    "type Theme = 'system' | 'light' | 'dark';",
    '',
    'export class UiStore {',
    "  theme: Theme = 'system';",
    '  sidebarOpen = true;',
    '',
    '  constructor() {',
    '    makeAutoObservable(this);',
    '  }',
    '',
    '  setTheme(theme: Theme) {',
    '    this.theme = theme;',
    '  }',
    '',
    '  toggleSidebar() {',
    '    this.sidebarOpen = !this.sidebarOpen;',
    '  }',
    '}',
    '',
  ].join('\n')],
  ['src/app/model/preferences.ts', "export const defaultTheme = 'system';\n"],
  ['src/shared/ui/card.ts', 'export const cardHeaderHeight = 40;\n'],
  ['README.md', '# GitHome Demo\n\nЛокальный репозиторий с тестовыми файлами.\n'],
  ['package.json', '{\n  "name": "githome-demo",\n  "private": true\n}\n'],
]);
const storage = {
  activeId: 'files-demo',
  items: [{ id: 'files-demo', provider: 'gitlab', gitlabUrl: `https://${host}`, gitToken: 'demo' }],
};
const send = (res, value, status = 200) => res.writeHead(status, {
  'Content-Type': 'application/json; charset=utf-8',
}).end(JSON.stringify(value));

const server = await createServer({
  mode: 'files-demo',
  server: { host: '127.0.0.1', port, strictPort: true },
  plugins: [{
    name: 'local-files-demo',
    enforce: 'pre',
    configureServer(vite) {
      vite.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', origin);
        if (url.pathname === '/') return res.writeHead(302, { Location: start }).end();
        if (url.pathname.startsWith('/demo/githome/-/blob/')) {
          const path = decodeURIComponent(url.pathname.slice('/demo/githome/-/blob/main/'.length));
          return res.writeHead(files.has(path) ? 200 : 404, {
            'Content-Type': 'text/plain; charset=utf-8',
          }).end(files.get(path) ?? 'Файл не найден');
        }
        if (!/^\/(git|forge)-proxy\//.test(url.pathname)) return next();
        const prefix = `/git-proxy/${host}/api/`;
        if (!url.pathname.startsWith(prefix)) return send(res, { message: 'Only demo data is available' }, 403);
        const api = url.pathname.slice(prefix.length);
        if (api === 'graphql') return send(res, { data: {} });
        if (api === 'v4/user') return send(res, user);
        if (api === 'v4/projects') return send(res, [project]);
        if (api === 'v4/merge_requests') return send(res, [mr]);
        const endpoint = api.replace(/^v4\/projects\/(?:77|demo%2Fgithome)(?=\/|$)/i, '');
        if (endpoint === '') return send(res, project);
        if (endpoint === '/merge_requests') return send(res, [mr]);
        if (endpoint === '/merge_requests/61') return send(res, mr);
        if (endpoint === '/merge_requests/61/approvals') return send(res, { approved: true, approved_by: [] });

        if (endpoint === '/repository/branches') return send(res, [branch]);
        if (endpoint.startsWith('/repository/branches/')) return send(res, branch);
        if (endpoint === '/repository/commits') return send(res, [commit]);
        if (endpoint.startsWith('/repository/commits/')) return send(res, commit);
        if (endpoint === '/repository/tree') {
          const directory = url.searchParams.get('path');
          const prefix = directory ? directory + '/' : '';
          const entries = new Map();
          for (const path of files.keys()) {
            if (!path.startsWith(prefix)) continue;
            const [name, nested] = path.slice(prefix.length).split('/');
            const entry = prefix + name;
            entries.set(entry, { id: entry, name, path: entry, type: nested ? 'tree' : 'blob' });
          }
          return send(res, [...entries.values()]);
        }
        if (endpoint === '/search') {
          const query = url.searchParams.get('search')?.toLowerCase();
          const entries = [...files].flatMap(([path, text]) => {
            if (!query) return [];
            const filename = /^filename:\*(.+)\*$/.exec(query)?.[1];
            if (filename) return path.toLowerCase().includes(filename) ? [{ path, basename: path.split('/').at(-1) }] : [];
            if (url.searchParams.get('scope') === 'blobs') {
              const line = text.split('\n').findIndex((line) => line.toLowerCase().includes(query));
              return line < 0 ? [] : [{ path, filename: path, data: text.split('\n')[line], startline: line + 1 }];
            }
            return path.toLowerCase().includes(query) ? [{ path, filename: path }] : [];
          });
          return send(res, entries);
        }
        const match = /^\/repository\/files\/([^/]+)\/raw$/.exec(endpoint);
        if (match) {
          const path = decodeURIComponent(match[1]);
          return res.writeHead(files.has(path) ? 200 : 404, {
            'Content-Type': 'text/plain; charset=utf-8',
          }).end(files.get(path) ?? 'Файл не найден');
        }
        if (endpoint === '/repository/readme') return send(res, { file_name: 'README.md', content: files.get('README.md') });
        return send(res, []);
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler() {
        return [{
          tag: 'script', injectTo: 'head-prepend',
          children: `localStorage.setItem('githome:connections', ${JSON.stringify(JSON.stringify(storage))}); if (!localStorage.getItem('githome.language')) localStorage.setItem('githome.language', 'ru');`,
        }];
      },
    },
  }],
});
await server.listen();
console.log(`Files demo: ${origin}${start}`);
