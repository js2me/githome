// Build with pnpm build:app, then run under xvfb-run -a on Linux without a display.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';
import puppeteer from 'puppeteer-core';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const dist = join(repo, 'dist');
const index = await readFile(join(dist, 'index.html'), 'utf8');
const preload = await readFile(join(repo, 'dist-electron', 'preload.cjs'), 'utf8');
assert.match(preload, /agent-proxy:create/, 'Run pnpm build:app before the desktop smoke test.');
const fixtureToken = 'fixture-provider-token-not-a-real-credential';
const connectionId = 'desktop-fixture';
const apiCalls = [];
const projects = [{ id: 37, name: 'GitHome local fixture' }];
const mimeTypes = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

let origin;
const fixture = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    const fixturePath = url.pathname.replace(/^\/git-proxy\/[^/]+/, '');
    if (fixturePath.startsWith('/api/')) {
      const direct = fixturePath === url.pathname;
      if (direct) apiCalls.push({
        method: req.method, path: fixturePath + url.search,
        providerAuthenticated: req.headers['private-token'] === fixtureToken,
        unrelatedAuthorization: req.headers.authorization !== undefined,
      });
      const payload = fixturePath === '/api/v4/user'
        ? { id: 1, username: 'fixture', name: 'GitHome Fixture' }
        : direct && fixturePath === '/api/v4/projects' ? projects : [];
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload));
      return;
    }
    const asset = resolve(dist, `.${url.pathname}`);
    if (relative(dist, asset).startsWith('..')) {
      res.writeHead(404).end();
    } else if (url.pathname === '/') {
      const connection = {
        id: connectionId, provider: 'gitlab', gitlabUrl: origin,
        gitToken: fixtureToken, credentialsRevision: 'fixture-1',
      };
      const saved = JSON.stringify({ items: [connection], activeId: connectionId });
      const bootstrap = `<script>localStorage.setItem('githome.language', 'en');localStorage.setItem('githome:connections', ${JSON.stringify(saved)});</script>`;
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(index.replace('<head>', `<head>${bootstrap}`));
    } else {
      const content = await readFile(asset);
      res.writeHead(200, { 'Content-Type': mimeTypes[extname(asset)] ?? 'application/octet-stream' }).end(content);
    }
  } catch {
    res.writeHead(404).end();
  }
});

const sandbox = await mkdtemp(join(tmpdir(), 'githome-agent-proxy-check-'));
let child;
let childExit;
let browser;
try {
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  origin = `http://127.0.0.1:${fixture.address().port}`;

  // Integrations also checks for Codex. Prevent the fixture from running the user's CLI.
  await writeFile(join(sandbox, 'codex'), '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  const env = {
    ...process.env,
    PATH: [sandbox, process.env.PATH].filter(Boolean).join(delimiter),
    VITE_DEV_SERVER_URL: origin,
    XDG_CONFIG_HOME: join(sandbox, 'config'),
    XDG_CACHE_HOME: join(sandbox, 'cache'),
    XDG_DATA_HOME: join(sandbox, 'data'),
  };
  delete env.ELECTRON_RUN_AS_NODE;
  child = spawn(electron, [
    '--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
    '--disable-component-update', '--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--remote-debugging-port=0', `--user-data-dir=${join(sandbox, 'profile')}`, repo,
  ], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  childExit = new Promise(resolveExit => child.once('close', resolveExit));
  const browserWSEndpoint = await new Promise((resolveEndpoint, reject) => {
    const timeout = setTimeout(() => reject(new Error('Electron did not open its test DevTools port.')), 15_000);
    const finish = (error, value) => {
      clearTimeout(timeout);
      if (error) reject(error);
      else resolveEndpoint(value);
    };
    let stderr = '';
    child.stderr.on('data', chunk => {
      stderr = (stderr + chunk).slice(-4096);
      const endpoint = /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+)/.exec(stderr)?.[1];
      if (endpoint) finish(undefined, endpoint);
    });
    child.once('error', error => finish(error));
    child.once('exit', code => finish(new Error(`Electron exited (${code}) before test startup. Run under xvfb-run on Linux without a display.`)));
  });

  browser = await puppeteer.connect({ browserWSEndpoint });
  const target = await browser.waitForTarget(item => item.type() === 'page' && item.url().startsWith(`${origin}/`));
  const page = await target.page();
  page.setDefaultTimeout(15_000);
  const section = 'section[aria-labelledby="settings-agent-proxy"]';
  await page.locator('button[aria-label="Settings"]').click();
  await page.locator('dialog button::-p-text(Integrations)').click();
  await page.waitForSelector(`${section} select`);
  assert.equal(await page.$eval(`${section} select`, select => select.value), 'read');
  await page.locator(`${section} button::-p-text(Create token)`).click();
  await page.waitForSelector(`${section} input[readonly]`);
  const [baseUrl, token] = await page.$$eval(`${section} input[readonly]`, inputs => inputs.map(input => input.value));
  assert.match(baseUrl, /^http:\/\/127\.0\.0\.1:\d+\/v1\/upstream$/);
  assert.ok(token && token !== fixtureToken);
  const identity = new URL('/v1/connection', baseUrl);
  const request = (url, options = {}) => fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5_000),
    redirect: 'error',
  });
  const identified = await request(identity);
  assert.equal(identified.status, 200);
  const metadata = await identified.json();
  assert.deepEqual({ connectionId: metadata.connectionId, provider: metadata.provider, mode: metadata.mode }, {
    connectionId, provider: 'gitlab', mode: 'read',
  });
  assert.equal(JSON.stringify(metadata).includes(fixtureToken), false);

  const upstream = `${baseUrl}/api/v4/projects?membership=true`;
  const read = await request(upstream);
  assert.equal(read.status, 200);
  assert.deepEqual(await read.json(), projects);
  const prohibited = await request(upstream, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name":"must not reach fixture"}',
  });
  assert.equal(prohibited.status, 403);
  assert.deepEqual(apiCalls, [{
    method: 'GET', path: '/api/v4/projects?membership=true',
    providerAuthenticated: true, unrelatedAuthorization: false,
  }]);

  await page.locator(`${section} button::-p-text(Revoke)`).click();
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('No active tokens.'), {}, section);
  assert.equal((await request(identity)).status, 401);
  console.log('✓ Electron Agent API creates a read token, proxies only the allowed GitLab request, and revokes access');
} finally {
  await browser?.disconnect();
  if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  await childExit;
  fixture.closeAllConnections();
  if (fixture.listening) await new Promise(resolveClose => fixture.close(resolveClose));
  await rm(sandbox, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 });
}
