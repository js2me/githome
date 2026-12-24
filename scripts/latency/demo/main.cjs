const { app, BrowserWindow, session } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const { REVIEW_RENDERER: variant, REVIEW_BUNDLE: dist } = process.env;
const fileCount = Number(process.env.REVIEW_FILES);
const origin = 'http://127.0.0.1';
const types = {
  js: 'text/javascript',
  css: 'text/css',
  woff2: 'font/woff2',
  wasm: 'application/wasm',
  png: 'image/png',
  svg: 'image/svg+xml',
};
const reply = (value, type, status = 200) =>
  new Response(value, { status, headers: { 'Content-Type': type } });
let win;

async function run() {
  const { reviewRequests, route, connection } = await import('../fixture.mjs');
  const respondToReview = reviewRequests(fileCount);
  const storage = { items: [connection], activeId: connection.id };
  const host = new URL(connection.gitlabUrl).host;
  const html = (
    await fs.readFile(path.join(dist, 'index.html'), 'utf8')
  ).replace(
    '<head>',
    () => `<head><script>
    localStorage.setItem('githome.language','ru');
    localStorage.setItem('githome:codex-enabled','true');
    localStorage.setItem('githome:connections',${JSON.stringify(JSON.stringify(storage))});
    window.githomeAi = {
      status: async () => ({installed:true,loggedIn:true}),
      subscribe: () => () => {},
      run: async () => ({status:'error',message:'Демонстрация работает без подключения к AI.'}),
    };
  </script>`,
  );
  // The renderer only sees the synthetic GitLab and bundled assets, with no TCP listener.
  const sandbox = session.defaultSession;
  sandbox.setPermissionRequestHandler((_web, _permission, respond) =>
    respond(false),
  );
  sandbox.setPermissionCheckHandler(() => false);
  sandbox.webRequest.onBeforeRequest((details, done) => {
    const url = new URL(details.url);
    done({ cancel: url.origin !== origin && url.protocol !== 'data:' });
  });
  sandbox.protocol.handle('http', async (request) => {
    const url = new URL(request.url);
    const { pathname } = url;
    if (url.origin !== origin || request.method !== 'GET')
      return new Response(null, { status: 403 });
    if (/^\/(assets|file-icons)\/[\w.-]+$/.test(pathname)) {
      const type = types[path.extname(pathname).slice(1)];
      if (!type) return new Response(null, { status: 404 });
      try {
        return reply(await fs.readFile(path.join(dist, pathname)), type);
      } catch {
        return new Response(null, { status: 404 });
      }
    }
    if (pathname.startsWith(`/git-proxy/${host}/`)) {
      let response;
      await respondToReview({
        url: () => url.href,
        method: () => request.method,
        respond: ({ body, status, contentType }) => {
          response = reply(body, contentType, status);
        },
      });
      return response;
    }
    if (request.mode === 'navigate' || pathname.startsWith('/repository/'))
      return reply(html, 'text/html; charset=utf-8');
    return new Response(null, { status: 404 });
  });
  const labels = {
    before: 'До правок',
    after: 'После правок',
    search: 'Эксперимент с поиском',
  };
  const title = `GitHome · ${labels[variant]} · Локальный пример, файлов ${fileCount}`;
  win = new BrowserWindow({
    width: 1460,
    height: 930,
    title,
    useContentSize: true,
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  win.removeMenu();
  win.on('page-title-updated', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => {
    if (new URL(url).origin !== origin) e.preventDefault();
  });
  await win.loadURL(origin + route);
  if (process.env.REVIEW_CHECK === '1') {
    const check = require('./check.cjs');
    await check(win, fileCount, variant);
    app.quit();
  }
}
app.on('window-all-closed', () => app.quit());
app
  .whenReady()
  .then(run)
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
