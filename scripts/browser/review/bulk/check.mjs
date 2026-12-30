import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { createFixture, host } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const data = createFixture();
const errors = [];
const list = base + '/repository/77/merge-requests';
const rows = 'main [data-mr-list-rows] > li > button';
const checkbox = 'main [data-bulk-select]';
const dialog = 'dialog.mr-bulk-dialog[open]';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const count = async (selector, number) =>
  page.waitForFunction((s, n) => document.querySelectorAll(s).length === n, {}, selector, number);
const field = (name, value) => page.select(dialog + ' select[name=' + name + ']', value);
const row = (iid) => '[data-bulk-iid="' + iid + '"]';
const status = async (iid, value) => visible(row(iid) + '[data-bulk-status="' + value + '"]');
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-bulk-' + name + '.webp' });
};
const choose = async (name, term) => {
  const trigger = '[data-bulk-choice=' + name + '] button:not(:disabled)';
  await click(trigger);
  const combo = '.mr-choices input[role=combobox]';
  await visible(combo);
  await page.type(combo, term);
  await count('.mr-choices [role=option]', 1);
  await page.keyboard.press('Enter');
  if (name !== 'milestone') await page.keyboard.press('Escape');
  await visible(trigger + '[aria-expanded=false]');
};
const fit = async () => {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(
    await page.$eval(dialog, (el) =>
      [el, ...el.querySelectorAll('.bulk-content,.bulk-list,.bulk-fields,.gh-dialog-foot,.gh-dialog-head')]
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.className),
    ),
    [],
  );
  assert.equal(
    await page.$eval(dialog, (el) => {
      const rect = el.querySelector('.gh-dialog-foot').getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight + 1 && el.scrollHeight <= el.clientHeight + 1;
    }),
    true,
  );
};
const desktop = { width: 1360, height: 830 };
const mobile = { width: 320, height: 640 };
let step = 'entry and keyboard selection';
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/src/'))
      errors.push(response.status() + ' ' + response.url());
  });
  await page.setViewport(desktop);
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        id: new URL(location.href).searchParams.get('account') || 'bulk',
        provider: 'gitlab',
        gitlabUrl: 'https://' + host,
        gitToken: 'private-fixture',
      };
      localStorage.setItem('githome.language', lang);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ activeId: account.id, items: [account] }),
      );
    },
    host,
    lang,
  );
  await mockProxy(page, '*/git-proxy/*', data.handle);
  await page.goto(list, { waitUntil: 'domcontentloaded' });
  await visible(rows);
  await count(checkbox, 0);
  await click('[data-bulk-toggle]');
  await count(checkbox, 5);
  await count(checkbox + ':checked', 0);
  await visible('[data-bulk-edit]:disabled');
  await click(checkbox);
  await count(checkbox + ':checked', 1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await count(checkbox + ':checked', 2);
  assert.equal(new URL(page.url()).pathname, new URL(list).pathname);
  await click('[data-bulk-clear]');
  await count(checkbox + ':checked', 0);
  await click('[data-bulk-loaded]');
  await count(checkbox + ':checked', 5);
  await screen('selection');
  step = 'retain checked rows across filters and exclude a hidden row';
  await click('[data-mr-list-filter=closed]');
  await count(checkbox, 1);
  await visible('main [data-bulk-hidden]');
  await click(checkbox);
  await click('[data-bulk-edit]');
  await visible(dialog);
  await visible('[data-bulk-preview]:disabled');
  await count('[data-bulk-iid]', 6);
  await count('[data-bulk-iid] [data-bulk-hidden]', 5);
  await click(row(5) + ' button');
  await count('[data-bulk-iid]', 5);
  await fit();
  await screen('editor');
  step = 'choose metadata and check mobile layout';
  await field('assignees', 'add');
  await visible('[data-bulk-preview]:disabled');
  await choose('assignees', 'Tim');
  await field('reviewers', 'set');
  await choose('reviewers', 'Mia');
  await field('milestone', 'set');
  await choose('milestone', 'v2');
  await field('subscription', 'subscribe');
  await choose('addLabels', 'urgent');
  await choose('removeLabels', 'backend');
  await fit();
  await screen('populated');
  await page.setViewport(mobile);
  await fit();
  await screen('mobile');
  step = 'read-only preview and stale/forbidden updates';
  data.denied.add(2);
  data.subscriptionFails.add(4);
  await click('[data-bulk-preview]');
  await visible('[data-bulk-confirm]:enabled');
  await status(1, 'ready');
  await status(2, 'denied');
  await status(3, 'ready');
  await status(4, 'ready');
  await status(6, 'ready');
  await fit();
  await screen('mobile-preview');
  assert.deepEqual(data.writes, []);
  await page.setViewport(desktop);
  await click('[data-bulk-back]');
  await visible('[data-bulk-preview]:enabled');
  assert.equal(await page.$eval('select[name=subscription]', (el) => el.value), 'subscribe');
  await click('[data-bulk-preview]');
  await visible('[data-bulk-confirm]:enabled');
  await fit();
  await screen('preview');
  assert.deepEqual(data.writes, []);
  data.requests[2].updated_at = '2026-12-03T01:00:00Z';
  data.denied.add(6);
  data.permissions.length = 0;
  await click('[data-bulk-confirm]');
  await visible('[data-bulk-done]');
  await status(1, 'saved');
  await status(2, 'denied');
  await status(3, 'stale');
  await status(4, 'partial');
  await status(6, 'denied');
  const fields = {
    assignee_ids: [21, 22],
    reviewer_ids: [23],
    milestone_id: 44,
    add_labels: 'urgent',
    remove_labels: 'backend',
  };
  const path = '/api/v4/projects/77/merge_requests/';
  assert.deepEqual(data.writes, [
    ['PUT', path + 1, fields],
    ['POST', path + '1/subscribe', {}],
    ['PUT', path + 4, fields],
    ['POST', path + '4/subscribe', {}],
  ]);
  assert.deepEqual(data.permissions, [1, 1, 3, 4, 4, 6]);
  await fit();
  await screen('results');
  await click('[data-bulk-done]');
  await count(checkbox, 0);
  step = 'no-op and merged status changes';
  data.denied.clear();
  data.writes.length = 0;
  await click('[data-bulk-toggle]');
  await count(checkbox + ':checked', 0);
  await click(checkbox);
  await click('[data-mr-list-filter=merged]');
  await visible(checkbox + ':not(:checked)');
  await click(checkbox);
  await click('[data-bulk-edit]');
  await field('state', 'close');
  await click('[data-bulk-preview]');
  await visible('[data-bulk-confirm]:disabled');
  await status(6, 'unchanged');
  await status(7, 'unsupported');
  assert.deepEqual(data.writes, []);
  await page.keyboard.press('Escape');
  await count(dialog, 0);
  await click('[data-bulk-clear]');
  step = 'stop after a single write';
  await click('[data-mr-list-filter=opened]');
  await count(checkbox, 5);
  await click('[data-bulk-loaded]');
  await click('[data-bulk-edit]');
  await field('state', 'close');
  await click('[data-bulk-preview]');
  await visible('[data-bulk-confirm]:enabled');
  data.gate = Promise.withResolvers();
  await click('[data-bulk-confirm]');
  await status(1, 'saving');
  await data.blocked.promise;
  await click('[data-bulk-stop]');
  await visible('[data-bulk-stop]:disabled');
  await fit();
  await screen('progress');
  data.gate.resolve();
  await visible('[data-bulk-done]');
  await status(1, 'saved');
  await count('[data-bulk-status=stopped]', 4);
  assert.deepEqual(data.writes, [['PUT', path + 1, { state_event: 'close' }]]);
  await click('[data-bulk-done]');
  step = 'avoid re-creating labels removed between preview and save';
  data.writes.length = 0;
  await click('[data-bulk-toggle]');
  await count(checkbox, 4);
  await click(checkbox);
  await click('[data-bulk-edit]');
  await choose('addLabels', 'urgent');
  await click('[data-bulk-preview]');
  await visible('[data-bulk-confirm]:enabled');
  data.labels[1].name = 'renamed';
  await click('[data-bulk-confirm]');
  await visible('[data-bulk-done]');
  await status(2, 'labelChanged');
  assert.deepEqual(data.writes, []);
  await click('[data-bulk-done]');
  step = 'read-only project';
  data.project.permissions.project_access.access_level = 20;
  data.writes.length = 0;
  await click('[data-bulk-toggle]');
  await click(checkbox);
  await click('[data-bulk-edit]');
  await field('state', 'close');
  await click('[data-bulk-preview]');
  await visible('[data-bulk-confirm]:disabled');
  await visible('[data-bulk-status=denied]');
  assert.deepEqual(data.writes, []);
  await page.goto(list + '?account=bulk-reader', { waitUntil: 'domcontentloaded' });
  await visible(rows);
  await count('[data-bulk-toggle]', 0);
  assert.deepEqual(errors, []);
  console.log('MR bulk edit passed', lang);
} catch (error) {
  console.error(
    step,
    page.url(),
    await page.evaluate(() => document.body.innerText.slice(0, 3100)),
    data.writes,
    errors,
  );
  await screen('failure');
  throw error;
} finally {
  data.gate?.resolve();
  await browser.close();
}
