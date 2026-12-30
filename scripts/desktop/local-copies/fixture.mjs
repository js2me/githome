// Linux desktop integration fixture. Serve only the test build,
// throwaway Git copies and a read-only local Git smart HTTP backend.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';
import puppeteer from 'puppeteer-core';

const repo = fileURLToPath(new URL('../../../', import.meta.url));

export async function withLocalCopies(check) {
  await readFile(join(repo, 'dist-electron', 'preload.cjs'));

  const root = await mkdtemp(join(tmpdir(), 'githome-local-copies-'));
  const profile = join(root, 'profile');
  const bin = join(root, 'bin');
  const serverHome = join(root, 'remote');
  const cred = 'sample-only';
  const env = {
    ...Object.fromEntries(
      [
        'DISPLAY',
        'LANG',
        'WAYLAND_DISPLAY',
        'XAUTHORITY',
        'XDG_RUNTIME_DIR',
        'TMPDIR',
        'DBUS_SESSION_BUS_ADDRESS',
      ]
        .filter((name) => process.env[name])
        .map((name) => [name, process.env[name]]),
    ),
    LC_ALL: 'C',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    HOME: root,
    XDG_CONFIG_HOME: join(root, 'config'),
    XDG_CACHE_HOME: join(root, 'cache'),
    XDG_DATA_HOME: join(root, 'data'),
    PATH: bin + ':' + process.env.PATH,
    NO_PROXY: '127.0.0.1',
    no_proxy: '127.0.0.1',
  };
  const exec = (cwd, cmd, args, extra = {}) =>
    execFileSync(cmd, args, {
      cwd,
      env,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      ...extra,
    });
  const git = (cwd, ...args) =>
    exec(cwd, '/usr/bin/git', [
      '-c',
      'user.name=Tester',
      '-c',
      'user.email=test@local.example',
      ...args,
    ]).trim();
  const cert = join(root, 'cert.pem'),
    key = join(root, 'key.pem');
  let app, server, child, exit, browser, page;
  try {
    await Promise.all(
      [profile, bin, join(serverHome, 'team')].map((path) => mkdir(path, { recursive: true })),
    );
    exec(root, 'openssl', [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-keyout',
      key,
      '-out',
      cert,
    ]);
    // The fixture's private CA is only trusted by the child Git process.
    await writeFile(
      join(bin, 'git'),
      '#!/bin/sh\nexec /usr/bin/git -c http.sslCAInfo="$(dirname "$0")/../cert.pem" "$@"\n',
      { mode: 0o700 },
    );
    await writeFile(join(bin, 'codex'), '#!/bin/sh\nexit 1\n', { mode: 0o700 });
    let packs = 0;
    server = createServer(
      { cert: await readFile(cert), key: await readFile(key) },
      async (req, res) => {
        const { pathname, search } = new URL(req.url, 'https://127.0.0.1');
        if (
          !/^\/team\/sample\.git\/(info\/refs|git-upload-pack)$/.test(pathname) ||
          req.headers.authorization !== 'Basic ' + Buffer.from('oauth2:' + cred).toString('base64')
        )
          return res.writeHead(403).end();
        const input = [];
        for await (const part of req) input.push(part);
        const body = Buffer.concat(input);
        if (req.method === 'POST') packs++;
        const response = exec(serverHome, '/usr/bin/git', ['http-backend'], {
          input: body,
          encoding: 'buffer',
          env: {
            ...env,
            GIT_HTTP_EXPORT_ALL: '1',
            GIT_PROJECT_ROOT: serverHome,
            PATH_INFO: pathname,
            QUERY_STRING: search.slice(1),
            REQUEST_METHOD: req.method,
            CONTENT_TYPE: req.headers['content-type'] || '',
            CONTENT_LENGTH: String(body.length),
            HTTP_GIT_PROTOCOL: req.headers['git-protocol'] ?? '',
            REMOTE_ADDR: '127.0.0.1',
          },
        });
        const split = response.indexOf('\r\n\r\n');
        for (const line of response.subarray(0, split).toString('ascii').split('\r\n')) {
          const index = line.indexOf(': ');
          if (line.startsWith('Status: ')) res.statusCode = Number(line.slice(8, 11));
          else res.setHeader(line.slice(0, index), line.slice(index + 2));
        }
        res.end(response.subarray(split + 4));
      },
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const gitlabUrl = 'https://127.0.0.1:' + server.address().port;
    const connection = { id: 'smoke', provider: 'gitlab', gitToken: cred, gitlabUrl };
    const project = {
      id: 77,
      name: 'sample',
      path: 'sample',
      path_with_namespace: 'team/sample',
      default_branch: 'main',
      web_url: gitlabUrl + '/team/sample',
    };
    const remote = join(serverHome, 'team/sample.git');
    const author = join(root, 'seed');
    git(root, 'init', '-b', 'main', author);
    await writeFile(join(author, 'file.txt'), 'base\n');
    git(author, 'add', 'file.txt');
    git(author, 'commit', '-m', 'base');
    const previous = git(author, 'rev-parse', 'HEAD');
    git(root, 'clone', '--bare', author, remote);
    const names = ['clean-alpha', 'clean-beta', 'dirty', 'diverged'];
    const work = join(root, 'work area');
    await mkdir(work);
    const copies = names.map((name) => join(work, name));
    const entries = copies.map((path, i) => {
      git(root, 'clone', '--no-local', remote, path);
      git(path, 'remote', 'set-url', 'origin', gitlabUrl + '/team/sample.git');
      git(path, 'branch', 'merged/local');
      git(path, 'branch', 'topic/batch');
      return { id: names[i], connectionId: 'smoke', projectId: 77, path };
    });
    await writeFile(join(profile, 'local-copies.json'), JSON.stringify(entries));
    await writeFile(join(copies[2], 'file.txt'), 'my unsaved work\n');
    await writeFile(join(copies[3], 'local.txt'), 'local branch\n');
    git(copies[3], 'add', 'local.txt');
    git(copies[3], 'commit', '-m', 'local commit');
    const diverged = git(copies[3], 'rev-parse', 'HEAD');
    await writeFile(join(author, 'file.txt'), 'updated\n');
    git(author, 'commit', '-am', 'New server changes');
    git(author, 'push', remote, 'main');
    const desired = git(author, 'rev-parse', 'HEAD');
    const nested = join(work, 'team');
    const found = ['docs', 'ui', 'other'].map((name) => join(nested, name));
    await mkdir(nested);
    for (const path of found) {
      git(root, 'clone', '--no-local', remote, path);
      const origin = path === found[2] ? 'https://other.invalid' : gitlabUrl;
      git(path, 'remote', 'set-url', 'origin', origin + '/team/sample.git');
    }
    await symlink(author, join(work, 'linked'), 'dir');
    env.GITHOME_TEST_PICKED_ROOT = work;
    const lookups = [];
    console.log('Four disposable checkouts ready');
    const bootstrap =
      "<script>localStorage.setItem('githome.language','en');localStorage.setItem('githome:connections'," +
      JSON.stringify(JSON.stringify({ items: [connection], activeId: connection.id })) +
      ');</script>';
    const html = (await readFile(join(repo, 'dist/index.html'), 'utf8')).replace(
      '<head>',
      '<head>' + bootstrap,
    );
    app = http(async (req, res) => {
      const { pathname } = new URL(req.url, 'http://127.0.0.1');
      if (pathname.startsWith('/git-proxy/')) {
        const p = decodeURIComponent(pathname.split('/api/v4')[1] ?? '');
        if (p === '/projects/team/sample') lookups.push(p);
        const data =
          p === '/user'
            ? { id: 5, name: 'Demo', username: 'demo' }
            : p === '/projects/77' || p === '/projects/team/sample'
              ? project
              : p === '/projects'
                ? [project]
                : [];
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
      }
      if (pathname === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
      if (pathname.startsWith('/assets/')) {
        try {
          const data = await readFile(join(repo, 'dist', pathname));
          return res
            .writeHead(200, {
              'Content-Type':
                {
                  '.js': 'text/javascript',
                  '.css': 'text/css',
                  '.png': 'image/png',
                  '.woff2': 'font/woff2',
                  '.svg': 'image/svg+xml',
                }[extname(pathname)] || 'application/octet-stream',
            })
            .end(data);
        } catch {}
      }
      res.writeHead(404).end();
    });
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    env.VITE_DEV_SERVER_URL = 'http://127.0.0.1:' + app.address().port;
    child = spawn(
      electron,
      [
        ...(process.env.BENCH_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
        '--disable-dev-shm-usage',
        '--disable-background-networking',
        '--disable-component-update',
        '--no-proxy-server',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profile,
        fileURLToPath(new URL('./launch.mjs', import.meta.url)),
      ],
      { env, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    child.stderr.on('data', (data) => {
      if (data.toString().includes('FATAL')) console.error(data.toString().slice(-400));
    });
    exit = once(child, 'exit');
    const ws = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('failed to launch Electron')), 15000);
      let stderr = '';
      child.stderr.on('data', (data) => {
        stderr = (stderr + data).slice(-4096);
        const matched = stderr.match(
          /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+)/,
        );
        if (matched) {
          clearTimeout(timer);
          resolve(matched[1]);
        }
      });
      child.once('exit', () => {
        clearTimeout(timer);
        reject(Error('Exited before startup ' + stderr));
      });
    });
    browser = await puppeteer.connect({ browserWSEndpoint: ws, defaultViewport: null });
    page = await (
      await browser.waitForTarget(
        (t) => t.type() === 'page' && t.url().startsWith('http://127.0.0.1:'),
      )
    ).page();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const saved = async () =>
      JSON.parse(await readFile(join(profile, 'local-copies.json'), 'utf8'));
    await check({
      page,
      git,
      previous,
      desired,
      diverged,
      copies,
      packs: () => packs,
      discovery: { saved, found, lookups },
    });
    assert.deepEqual(errors, []);
  } catch (e) {
    if (page && !page.isClosed()) {
      console.error(await page.evaluate(() => document.body.innerText.slice(-1200)));
      if (process.env.GITHOME_SCREENSHOTS)
        await page
          .screenshot({ path: join(process.env.GITHOME_SCREENSHOTS, 'electron-failure.webp') })
          .catch(() => {});
    }
    throw e;
  } finally {
    await browser?.disconnect();
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    if (exit) {
      const timeout = setTimeout(() => child.kill('SIGKILL'), 5000);
      try {
        await exit;
      } finally {
        clearTimeout(timeout);
      }
    }
    if (app) {
      app.closeAllConnections();
      app.close();
    }
    if (server) {
      server.closeAllConnections();
      server.close();
    }
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
