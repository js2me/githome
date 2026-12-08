import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const cases = [
  {
    connection: { id: 'gitlab', provider: 'gitlab', gitlabUrl: 'https://gitlab.test', gitToken: 'test-token' },
    path: '/repository/77',
    files: '/repository/77/files?account=gitlab',
    repository: 'team/demo',
  },
  {
    connection: { id: 'github', provider: 'github', gitToken: 'test-token' },
    path: '/forge/github/octo/demo',
    files: '/forge/github/octo/demo?view=files',
    repository: 'octo/demo',
  },
];

try {
  for (const { connection, path, files, repository } of cases) {
    const context = await browser.createBrowserContext();
    try {
      const page = await context.newPage();
      await page.setViewport({ width: 1440, height: 900 });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.evaluateOnNewDocument(item => {
        if (location.origin === 'null') return;
        localStorage.setItem('githome.language', 'en');
        localStorage.setItem('githome:connections', JSON.stringify({ items: [item], activeId: item.id }));
      }, connection);
      const respond = (request, body, contentType = 'application/json') =>
        request.respond({ status: 200, contentType, body: contentType === 'application/json' ? JSON.stringify(body) : body });
      await mockProxy(page, '*/git-proxy/*', request => {
        const { pathname } = new URL(request.url());
        if (pathname.endsWith('/projects/77'))
          return respond(request, { id: 77, name: 'Demo', path_with_namespace: repository, default_branch: 'main' });
        if (pathname.endsWith('/raw')) return respond(request, 'export const value = 1;', 'text/plain');
        return respond(request, []);
      });
      await mockProxy(page, '*/forge-proxy/github/*', request => {
        const { pathname } = new URL(request.url());
        if (pathname.endsWith('/repos/octo/demo')) return respond(request, { default_branch: 'main' });
        if (pathname.includes('/git/commits/')) return respond(request, { tree: { sha: 'tree' } });
        if (pathname.endsWith('/git/trees/tree')) return respond(request, { tree: [{ type: 'blob', path: 'demo.js', sha: 'blob' }] });
        if (pathname.endsWith('/git/blobs/blob')) return respond(request, {
          encoding: 'base64', content: Buffer.from('export const value = 1;').toString('base64'),
        });
        return respond(request, []);
      });

      const url = new URL(files, base);
      const sha = 'a'.repeat(40);
      url.searchParams.set('branch', 'feature');
      url.searchParams.set('commit', sha);
      url.searchParams.set('file', 'demo.js');
      url.searchParams.set('lines', 'L1');
      const tab = `.workbench-tab-target[title="${repository} · Files"]`;
      await page.goto(url.href);
      await page.waitForSelector(`${tab}[aria-current="page"]`);
      await page.waitForSelector('[data-source-linked-line]');

      await page.locator('.workbench-tab-home').click();
      await page.waitForSelector('.workbench-tab-home[aria-current="page"]');
      await page.locator(tab).click();
      await page.waitForSelector(`${tab}[aria-current="page"]`);
      await page.waitForSelector('[data-source-linked-line]');
      assert.deepEqual(
        Object.fromEntries(new URL(page.url()).searchParams),
        Object.fromEntries(url.searchParams),
      );
      assert.equal((await page.$$(tab)).length, 1);

      await page.keyboard.down('Control');
      await page.keyboard.press('F4');
      await page.keyboard.up('Control');
      await page.waitForFunction(expected => location.pathname === expected &&
        !new URLSearchParams(location.search).has('view'), {}, path);
      assert.equal(await page.$(tab), null);

      await page.locator('.workbench-sections button::-p-text(Files)').click();
      await page.waitForSelector(`${tab}[aria-current="page"]`);
      assert.equal(new URL(page.url()).searchParams.get('file'), null);
      assert.deepEqual(errors, []);
      console.log(`✓ ${connection.provider}: Files tab opens, restores the file and lines, and closes`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
