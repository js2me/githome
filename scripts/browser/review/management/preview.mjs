// Run with node scripts/browser/review/management/preview.mjs.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { host, projectId } from '../../../demo/navigation/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';

process.env.GITHOME_DEMO_PORT = '0';
const { server } = await import('../../../demo/navigation/server.mjs');
await server.watcher.close();
const base = 'http://127.0.0.1:' + server.httpServer.address().port;
const path = '/git-proxy/' + host + '/api/v4/projects/' + projectId;
const query = [];
const writes = [];
const errors = [];
const dialog = 'dialog.mr-management[open]';
const panel = dialog + ' .mr-compare';
const trigger = panel + ' .mr-compare-toggle';
const source = dialog + ' input[name=source]';
const project = dialog + ' select[name=targetProject]';
const file = panel + ' .mr-compare-file';
const commit = panel + ' .mr-compare-commit';
const title = dialog + ' [name=title]';
const leading = 'src/old.ts';
const renamed = 'tests/' + 'component-'.repeat(12) + 'new.ts';
const changes = {
  commits: [
    {
      id: 'a'.repeat(40),
      short_id: 'aaaaaaaa',
      title: 'Add delivery date',
      message: 'Add delivery date\n\nPreserve local time.',
      author_name: 'Ada',
      committed_date: '2026-01-02',
    },
  ],
  diffs: [
    {
      old_path: leading,
      new_path: renamed,
      renamed_file: true,
      diff: '@@ -1 +1,2 @@\n-before\n+after\n+' + 'x'.repeat(250) + '\n',
    },
  ],
};
let browser;
let page;
try {
  const original = await (await fetch(base + path)).json();
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  page = await browser.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(error.message));
  let fail = true;
  await mockProxy(page, base + '/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const json = (data, status = 200) =>
      request.respond({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    if (request.method() === 'GET') {
      if (url.pathname === path)
        return json({
          ...original,
          forked_from_project: {
            id: 99,
            path_with_namespace: 'upstream/orders',
            default_branch: 'stable',
          },
        });
      if (url.pathname.endsWith('/99/repository/branches'))
        return json([{ name: 'stable', default: true }]);
      if (url.pathname.endsWith('/templates/merge_requests')) return json([]);
      if (url.pathname.endsWith('/repository/compare')) {
        const params = Object.fromEntries(url.searchParams);
        query.push([url.pathname, params]);
        if (params.to === 'missing' && fail) {
          fail = false;
          return json({}, 404);
        }
        if (params.to === 'missing') return json({ commits: [], diffs: [] });
        if (params.from_project_id) return json({ ...changes, compare_timeout: true, diffs: [] });
        return json(changes);
      }
    } else if (url.pathname === path + '/merge_requests') {
      writes.push(request.method());
      return json({}, 403);
    }
    return request.continue().catch(() => {});
  });
  const press = (key) => page.keyboard.press(key);
  const click = (selector) => page.locator(selector).click();
  const wait = (selector) => page.waitForSelector(selector, { visible: true });
  const fill = async (branch) => {
    await page.locator(source).fill(branch);
    await press('Tab');
  };
  const screenshot = async (name) => {
    if (process.env.MR_PREVIEW_SHOTS)
      await page.screenshot({
        path: process.env.MR_PREVIEW_SHOTS + '/' + name + '.png',
      });
  };
  const fits = async () => {
    assert.ok(
      await page.$eval(dialog, (node) =>
        [
          node,
          node.querySelector('.mr-scroll'),
          node.querySelector('.mr-compare'),
          node.querySelector('.mr-compare-list'),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    );
  };
  await page.setViewport({ width: 1280, height: 860 });
  await page.goto(base + '/repository/' + projectId + '/merge-requests', {
    waitUntil: 'domcontentloaded',
  });
  await click('main button[aria-label="Новый MR"]');
  await wait(source);
  await page.type(source, 'delivery');
  await wait(dialog + ' [role=option]');
  await press('Enter');
  await page.locator(title).fill('Manual title');
  await page.locator(dialog + ' [name=description]').fill('Unsent draft');
  assert.deepEqual(query, []);
  const fields = () =>
    page.$eval(dialog + ' form', (form) => JSON.stringify([...new FormData(form)]));
  const draft = await fields();
  await page.focus(trigger);
  await press('Enter');
  await wait(file);
  assert.deepEqual(query, [
    [path + '/repository/compare', { from: 'main', to: 'delivery-estimate', straight: 'false' }],
  ]);
  assert.equal(
    await page.$eval(file + ' code', (node) => node.textContent),
    leading + ' → ' + renamed,
  );
  await page.focus(file + ' summary');
  await press('Space');
  await wait(file + ' pre [data-prefix="+"]');
  assert.equal(
    await page.$eval(file + ' pre [data-prefix="-"]', (node) => node.textContent.trim()),
    '-before',
  );
  await fits();
  await screenshot('mr-preview');
  await page.setViewport({ width: 320, height: 620 });
  await fits();
  await screenshot('mr-preview-mobile');
  await page.focus(panel + ' .mr-compare-controls button:nth-child(2)');
  await page.keyboard.down('Control');
  await press('Enter');
  await page.keyboard.up('Control');
  assert.deepEqual(writes, []);
  await press('Enter');
  await wait(commit);
  assert.match(
    await page.$eval(commit, (node) => node.textContent),
    /Add delivery date.*Ada.*aaaaaaaa/,
  );
  await click(commit + ' summary');
  await wait(commit + ' code.select-all');
  assert.equal(
    await page.$eval(commit + ' .mr-compare-message p', (node) => node.textContent),
    'Preserve local time.',
  );
  assert.equal(
    await page.$eval(commit + ' code.select-all', (node) => node.textContent),
    'a'.repeat(40),
  );
  await fits();
  assert.equal(await fields(), draft);
  await press('Escape');
  await wait(trigger + '[aria-expanded=false]:focus');
  assert.deepEqual(writes, []);
  console.log(
    '✓ Lazy comparison, keyboard, responsive inline patch and commits, no submission or draft changes',
  );
  await page.setViewport({ width: 1280, height: 860 });
  await page.select(project, '99');
  await fill('stable');
  await click(trigger);
  await wait(panel + ' .mr-compare-warning');
  await wait(commit);
  assert.deepEqual(
    await page.$$eval(panel + ' .mr-compare-controls button span', (items) =>
      items.map((item) => item.textContent),
    ),
    ['—', '1'],
  );
  assert.deepEqual(query.at(-1), [
    path + '/repository/compare',
    { from: 'stable', to: 'stable', from_project_id: '99', straight: 'false' },
  ]);
  assert.ok(!(await page.$(file)));
  assert.ok(!(await page.$eval(panel, (node) => node.textContent)).includes('Нет изменений'));
  await page.select(project, String(projectId));
  await wait(file);
  await fill('main');
  await wait(dialog + ' .gh-error');
  assert.ok(!(await page.$(file)));
  await fill('missing');
  await wait(panel + ' [role=alert]');
  assert.ok(!(await page.$(commit)));
  await click(panel + ' .mr-compare-head .gh-btn-icon');
  await wait(panel + ' [role=status]::-p-text(Нет изменений)');
  assert.equal(query.filter(([, params]) => params.to === 'missing').length, 2);
  assert.ok(query.every(([, params]) => params.from !== params.to || params.from_project_id));
  assert.equal(await page.$eval(title, (node) => node.value), 'Manual title');
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  console.log('✓ Fork direction, partial result, branch change, retry and empty comparison');
} catch (error) {
  console.error({ url: page?.url(), query, writes, errors });
  if (page && process.env.MR_PREVIEW_SHOTS)
    await page.screenshot({ path: process.env.MR_PREVIEW_SHOTS + '/error.png' }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
