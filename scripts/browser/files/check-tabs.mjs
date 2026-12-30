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
      // Keep emulation stable while resizing. Toggling touch reloads the page
      // and would discard an in-memory queue before the close action runs.
      const device = connection.provider === 'gitlab' ? { isMobile: true, hasTouch: true } : {};
      await page.setViewport({ width: 1440, height: 900, ...device });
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
      const commits = [];
      const requests = [];
      const branches = [{ name: 'main', default: true }];
      await mockProxy(page, '*/git-proxy/*', request => {
        const { pathname } = new URL(request.url());
        if (pathname.endsWith('/projects/77'))
          return respond(request, {
            id: 77, name: 'Demo', path_with_namespace: repository, default_branch: 'main',
            forked_from_project: { id: 99, path_with_namespace: 'upstream/demo', default_branch: 'stable' },
          });
        if (pathname.endsWith('/projects/99'))
          return respond(request, { id: 99, path_with_namespace: 'upstream/demo', default_branch: 'stable' });
        if (pathname.endsWith('/projects/99/repository/branches'))
          return respond(request, [{ name: 'stable', default: true }]);
        if (pathname.endsWith('/repository/branches'))
          return respond(request, branches);
        if (pathname.endsWith('/repository/commits') && request.method() === 'POST') {
          const commit = JSON.parse(request.postData());
          commits.push(commit);
          if (commits.length === 1)
            return request.respond({ status: 409, contentType: 'text/plain', body: 'conflict' });
          branches.push({ name: commit.branch });
          return respond(request, { id: 'created' });
        }
        if (pathname.endsWith('/merge_requests') && request.method() === 'POST')
          requests.push(request.postData());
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
      if (connection.provider === 'gitlab') {
        const toolbar = '.repository-files-toolbar';
        const editor = '.repository-files dialog[open]';
        const prompt = 'dialog.workbench-discard-queue[open]';
        const click = (selector) => page.locator(selector).click();
        await click(toolbar + ' summary::-p-text(New)');
        await click(toolbar + ' button::-p-text(New file)');
        await page.locator(editor + ' [name=path]').fill('notes.txt');
        await page.locator(editor + ' [name=content]').fill('local work');
        await click(editor + ' button[name=stage]');
        await click(editor + ' button::-p-text(Continue browsing)');
        await page.waitForSelector(tab + ' [data-workbench-queued="1"]');
        await page.setViewport({ width: 320, height: 640, ...device });
        await click('.workbench-footer .workbench-picker-button');
        await click('[data-workbench-row]:has([data-workbench-queued]) > button:not([data-workbench-option])');
        await page.waitForSelector(prompt);
        assert.ok(await page.$eval(prompt, node =>
          node.innerText.includes('team/demo') && node.innerText.includes('main') &&
          node.innerText.includes('1 queued operation') && node.scrollWidth <= node.clientWidth));
        await click(prompt + ' .gh-btn-danger');
        await page.waitForFunction(expected => location.pathname === expected, {}, path);
        assert.equal(await page.$(tab), null);
        assert.ok(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))));
        await page.setViewport({ width: 1440, height: 900, ...device });
        await click('.workbench-sections button::-p-text(Files)');
        await page.waitForSelector(toolbar);
        assert.equal(await page.$(tab + ' [data-workbench-queued]'), null);
        assert.equal(await page.$(toolbar + ' .repository-open-queue'), null);
        console.log('✓ Explicitly discarding a staged queue closes Files on a narrow screen and releases its unload warning');
        await checkCommitRequest(page, commits, requests, device);
      }
      assert.deepEqual(errors, []);
      console.log(`✓ ${connection.provider}: Files tab opens, restores the file and lines, and closes`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

async function checkCommitRequest(page, commits, requests, device) {
  const toolbar = '.repository-files-toolbar';
  const editor = 'dialog.repository-remote[open]';
  const mr = 'dialog.mr-management[open]';
  const click = selector => page.locator(selector).click();
  const fill = (name, value) => page.locator(editor + ' [name=' + name + ']').fill(value);
  for (const staged of [false, true]) {
    const branch = staged ? 'fix/queued' : 'fix/immediate';
    const file = staged ? 'queued.md' : 'immediate.md';
    await click(toolbar + ' summary::-p-text(New)');
    await click(toolbar + ' button::-p-text(New file)');
    await fill('path', file);
    await fill('content', 'local draft');
    await fill('message', 'Update docs');
    assert.equal(await page.$(editor + ' [name=openRequest]'), null);
    await click(editor + ' [name=destination][value=new]');
    await fill('branch', branch);
    await click(editor + ' [name=openRequest]');
    if (staged) {
      await click(editor + ' [name=stage]');
      await page.waitForSelector(editor + '[data-mode=queue] [name=openRequest]:checked');
      await page.setViewport({ width: 320, height: 640, ...device });
      assert.ok(await page.$eval(editor, node => node.scrollWidth <= node.clientWidth));
    }
    await click(editor + ' [type=submit]');
    if (!staged) {
      await page.waitForSelector(editor + ' [role=alert]');
      assert.equal(await page.$(mr), null);
      assert.equal(requests.length, 0);
      await click(editor + ' [type=submit]');
    }
    await page.waitForSelector(mr + ' [name=source]');
    const current = () => page.$eval(mr + ' form', form => Object.fromEntries(new FormData(form)));
    const fields = await current();
    assert.equal(fields.source, branch);
    assert.equal(fields.target, 'main');
    assert.equal(fields.targetProject, '77');
    assert.equal(commits.at(-1).start_branch, staged ? 'fix/immediate' : 'main');
    assert.equal(commits.at(-1).branch, branch);
    assert.equal(commits.at(-1).openRequest, undefined);
    if (staged) {
      await page.select(mr + ' [name=targetProject]', '99');
      assert.equal((await current()).target, 'stable');
      await page.select(mr + ' [name=targetProject]', '77');
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector(mr, { hidden: true });
    const query = new URL(page.url()).searchParams;
    assert.equal(query.get('branch'), branch);
    assert.equal(query.get('file'), file);
    assert.equal(requests.length, 0);
  }
  assert.equal(commits.length, 3);
  console.log('✓ Immediate and staged commits open an editable MR only on success, including fork target selection, without publishing');
}
