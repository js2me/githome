import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';

const language = process.env.TEST_LANGUAGE ?? 'en';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [],
  writes = [];
const base = process.env.BASE ?? 'http://localhost:1420';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const count = (selector) => page.$$eval(selector, (nodes) => nodes.length);
const selected = (id) => '[data-git-row="' + id + '"] input';
const cleanup = '[data-git-cleanup]';
const dialog = 'dialog.git-cleanup[open]';
const item = '[data-cleanup-item]';
const preview = '[data-cleanup-preview]';
const confirm = '[data-cleanup-confirm]';
const search = '[data-cleanup-search]';
const all = '[data-cleanup-all]';
const done = '[data-cleanup-done]';
const idle = () => visible('.git-source button:enabled');
const deletions = () => page.evaluate(() => window.operations.filter((op) => op.kind === 'delete'));
const filter = async (value) => {
  await click(search);
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  if (value) await page.keyboard.type(value);
  else await page.keyboard.press('Backspace');
  await page.waitForFunction(
    (value) => document.querySelector('[data-cleanup-search]')?.value === value,
    {},
    value,
  );
};
const screenshot = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/cleanup-' + name + '-' + language + '.webp',
      quality: 92,
      type: 'webp',
    });
};
const resize = async (width, height = 820) => {
  await page.setViewport({ width, height });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(
    await page.$$eval(
      '.git-header,.git-actions,dialog[open],dialog[open] .gh-dialog-body,dialog[open] footer',
      (nodes) =>
        nodes
          .filter((node) => node.scrollWidth > node.clientWidth + 1)
          .map((node) => node.className),
    ),
    [],
  );
};
try {
  page.setDefaultTimeout(16000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1366, height: 900 });
  await page.evaluateOnNewDocument((language) => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://git.example.org',
    };
    localStorage.setItem('githome.language', language);
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
    const entries = [
      'portal',
      'backend',
      'api',
      'mobile',
      'payments',
      'search',
      'docs',
      'gateway',
      'analytics',
    ].map((name, i) => ({
      connectionId: account.id,
      projectId: 77,
      id: String(i),
      path: '/work/team/' + name,
    }));
    const head = 'a'.repeat(40);
    const removed = new Set();
    window.operations = [];
    const checkout = (id) => ({
      entry: entries[id],
      branch: 'main',
      head,
      tracking: { remote: 'origin', branch: 'main' },
      remotes: [
        {
          name: 'origin',
          transport: 'web',
          host: 'git.example.org',
          origin: account.gitlabUrl,
          path: 'team/demo',
        },
      ],
    });
    window.githomeDesktop = {
      platform: 'linux',
      localCopies: {
        entries: async () => ({ ok: true, value: entries }),
        pickCopies: async () => ({ ok: true, value: [] }),
        registerCopy: async () => ({ ok: false, error: 'gitFailed' }),
        inspect: async (id) => ({ ok: true, value: checkout(id) }),
        sync: async (id, op) => {
          window.operations.push({
            id,
            kind: op.kind,
            branch: op.branch,
            sha: op.sha,
            head: op.syncedHead,
          });
          if (op.kind === 'delete') {
            await window.hold?.promise;
            if (window.failure === id) return { ok: false, error: 'checkoutChanged' };
            if (
              op.syncedHead !== head ||
              op.expected.entry.id !== id ||
              removed.has(id + '/' + op.branch)
            )
              throw Error('Repeated deletion or wrong working directory');
            removed.add(id + '/' + op.branch);
          }
          return {
            ok: true,
            value: {
              checkout: checkout(id),
              dirty: id === '2',
              latest: 'a53a566 2026-12-28 Adjust default filters',
              branches: [
                {
                  name: 'feature/search',
                  sha: 'b'.repeat(40),
                  merged: true,
                  latest: '2026-12-25 Fix filters',
                },
                {
                  name: 'fix/sidebar',
                  sha: 'c'.repeat(40),
                  merged: true,
                  latest: '2026-12-26 Align navigation',
                },
                { name: 'main', sha: head, merged: true },
                { name: 'open', sha: 'd'.repeat(40), merged: false },
                { name: 'occupied', sha: 'e'.repeat(40), merged: true, inUse: true },
              ].filter((b) => !removed.has(id + '/' + b.name)),
              upstream: {
                sha: id === '3' ? 'f'.repeat(40) : head,
                behind: id === '3' ? 2 : 0,
                ahead: 0,
                incoming: [],
              },
            },
          };
        },
      },
    };
  }, language);
  let defaultBranch = 'main';
  let checks = 0;
  await mockProxy(page, '*/git-proxy/git.example.org/*', (request) => {
    const path = new URL(request.url()).pathname.split('/api/v4')[1];
    if (request.method() !== 'GET' && path) writes.push(path);
    if (path === '/projects/77') checks++;
    const project = {
      id: 77,
      name: 'demo',
      path_with_namespace: 'team/demo',
      web_url: 'https://git.example.org/team/demo',
      default_branch: defaultBranch,
    };
    const data =
      path === '/user'
        ? { id: 1, username: 'test', name: 'Test' }
        : path === '/projects/77'
          ? project
          : path === '/projects'
            ? [project]
            : [];
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  await page.goto(base);
  await click('[data-open-git]');
  await visible('[data-git-row="8"]');
  await idle();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await count(cleanup), 0);
  await click(selected(0));
  await visible(selected(0) + ':checked');
  await click(selected(1));
  await visible(selected(1) + ':checked');
  assert.equal(await count('tbody input:checked'), 2);
  await click('[data-git-fetch]');
  await idle();
  await click('.git-selection');
  await click(cleanup);
  await visible(search + ':focus');
  assert.equal(await count(item), 4, 'Only checked copies');
  await page.keyboard.press('Escape');
  await visible(cleanup + ':focus');
  await click('[data-git-fetch]');
  await idle();
  for (const width of [1366, 1100, 850, 700, 320]) {
    await resize(width);
    await screenshot('header-' + width);
  }
  await resize(1366);
  await click(cleanup);
  await visible(search + ':focus');
  assert.equal(await count(item), 14, 'Excludes dirty or behind copies and unsafe branches');
  assert.equal(await count(item + ' input:checked'), 0);
  assert.ok(await page.$(preview + ':disabled'));
  await page.keyboard.press('Escape');
  await visible(cleanup + ':focus');
  await click(selected(0));
  await click(selected(1));
  await click(cleanup);
  await visible(search + ':focus');
  assert.equal(await count(item), 4);
  await filter('filters');
  await click(all);
  assert.equal(await count(item + ' input:checked'), 2);
  await filter('portal');
  await visible('[data-cleanup-hidden]');
  assert.equal(await count(item + ' input:checked'), 1);
  assert.equal(await page.$eval(all, (el) => el.indeterminate), true);
  await screenshot('selected');
  await click(preview);
  await visible(confirm);
  assert.equal(await count(item), 2, 'Confirm includes the selection hidden by the search');
  assert.equal(await count('.git-cleanup-group'), 2);
  assert.equal(await count(item + ' input'), 0);
  assert.ok((await page.$eval(dialog, (el) => el.innerText)).includes('/work/team/backend'));
  await page.keyboard.press('Escape');
  await visible(search + ':focus');
  assert.equal(await page.$eval(all, (el) => el.indeterminate), true);
  assert.equal(await page.$eval(search, (el) => el.value), 'portal');
  assert.deepEqual(await deletions(), []);
  await click(all);
  await filter('');
  await gone('[data-cleanup-hidden]');
  assert.equal(await count(item + ' input:checked'), 3);
  await screenshot('choose');
  await click(preview);
  await visible(confirm);
  assert.equal(await count(item), 3);
  await screenshot('confirm');
  await resize(320, 640);
  await screenshot('mobile');
  await click('[data-cleanup-back]');
  await visible(search + ':focus');
  await screenshot('mobile-select');
  await click(preview);
  const before = checks;
  await page.evaluate(() => {
    window.failure = '1';
  });
  await click(confirm);
  await visible(done);
  await resize(320, 640);
  await screenshot('mobile-report');
  await resize(1366);
  await screenshot('report');
  assert.equal(checks - before, 3);
  assert.deepEqual((await deletions()).map((op) => [op.id, op.branch, op.sha, op.head]).sort(), [
    ['0', 'feature/search', 'b'.repeat(40), 'a'.repeat(40)],
    ['0', 'fix/sidebar', 'c'.repeat(40), 'a'.repeat(40)],
    ['1', 'feature/search', 'b'.repeat(40), 'a'.repeat(40)],
  ]);
  assert.equal(await count(item + ' .gh-error'), 1);
  assert.equal(await count(item + ' .text-brand-ink'), 2);
  await click(done);
  await gone(dialog);
  await visible('[data-git-fetch]:focus');
  await click('[data-git-fetch]');
  await idle();
  await click(cleanup);
  await click(all);
  await click(preview);
  defaultBranch = 'release';
  await click(confirm);
  await visible(done);
  assert.equal((await deletions()).length, 3);
  assert.equal(await count(item + ' .gh-error'), 1);
  assert.equal(await count(item), 2);
  await click(done);
  defaultBranch = 'main';
  await click('.git-selection');
  await click('[data-git-fetch]');
  await idle();
  await click(cleanup);
  await click(all);
  await click(preview);
  await page.evaluate(() => {
    window.failure = null;
    window.hold = Promise.withResolvers();
  });
  await click(confirm);
  await page.waitForFunction(
    () => window.operations.filter((op) => op.kind === 'delete').length === 6,
  );
  await page.keyboard.press('Escape');
  await click('[data-cleanup-stop]');
  await visible('[data-cleanup-stop]:disabled');
  await page.evaluate(() => window.hold.resolve());
  await visible(done);
  assert.equal((await deletions()).length, 6);
  assert.equal(await count(item), 12);
  assert.equal(await count(item + ' .text-brand-ink'), 3);
  assert.equal(await count(item + ' .gh-error'), 0);
  await click(done);
  await gone(dialog);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  console.log(
    'Passed merged local branches, filtering, preview, cancellation, rechecks, failures, stop and responsive layout',
    language,
  );
} catch (error) {
  console.error(errors, await page.evaluate(() => document.body.innerText.slice(-1100)));
  await screenshot('failed');
  throw error;
} finally {
  await browser.close();
}
