import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { host, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import { branch, content, createActivityFixture, file, longFile, second } from './fixture.mjs';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const base = process.env.BASE ?? 'http://localhost:1420';
const page = await browser.newPage();
const server = createActivityFixture();
const click = (selector) => page.locator(selector).click();
const fill = (selector, text) => page.locator(selector).fill(text);
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const value = (selector) => page.$eval(selector, (node) => node.value);
const url = (name) =>
  base +
  '/repository/' +
  projectId +
  '/files?' +
  new URLSearchParams({ branch: 'main', file: name });
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/files-' + name + '.webp' });
};
const fits = async (selector) =>
  assert.ok(
    await page.$eval(selector, (node) => {
      const box = node.getBoundingClientRect();
      return node.scrollWidth <= node.clientWidth && box.left >= 0 && box.right <= innerWidth;
    }),
    selector + ' must fit horizontally',
  );
const desktop = { width: 1340, height: 840, hasTouch: true };
const mobile = { width: 320, height: 680, hasTouch: true };
const badge = '.repository-file-requests';
const requests = '.repository-request-list';
const dialog = 'dialog.repository-remote[open]';
const branches = dialog + '[data-mode=branches]';
const options = (ref) => branches + ' button[aria-label="Actions · ' + ref + '"]';
const filter = (name) => branches + ' .repository-branches-filters button::-p-text(' + name + ')';
const template = dialog + ' .repository-file-templates';
const editor = dialog + ' textarea[name=content]';
const path = dialog + ' input[name=path]';
try {
  page.setDefaultTimeout(25_000);
  page.on('pageerror', (error) => server.errors.push(error.message));
  await page.setViewport(desktop);
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'files',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://' + host,
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ activeId: account.id, items: [account] }),
    );
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', server.handle);
  await page.goto(url(file));
  await visible(badge);
  assert.equal(await page.$eval(badge, (node) => node.innerText.trim()), '2');
  assert.deepEqual(server.pages, []);
  assert.equal(server.queries[0].path, file);
  assert.equal(server.queries[0].target, 'main');
  assert.equal(server.queries[0].project, 'team/session');
  const since = Date.parse(server.queries[0].since);
  assert.ok(Math.abs(Date.now() - since - 30 * 86400000) < 20000);
  await page.focus(badge);
  await page.keyboard.press('Enter');
  await visible(requests);
  const first = requests + ' a[href*="/merge-requests/7"]';
  const last = requests + ' a[href*="/merge-requests/27"]';
  await visible(first);
  assert.equal(
    await page.$eval(first, (node) => new URL(node.href).searchParams.get('account')),
    'files',
  );
  await click(requests + ' button');
  await visible(last);
  assert.equal(server.queries[1].after, 'next');
  assert.equal(server.queries[1].since, server.queries[0].since);
  await screen('requests');
  await page.setViewport(mobile);
  await fits(requests);
  await fits('.repository-file-header');
  assert.ok(
    await page.$eval('.repository-file-header', (header) => {
      const menu = header.querySelector('button[aria-label="File actions"]');
      const edit = header.querySelector('button.repository-edit-file');
      return (
        menu.getBoundingClientRect().top === edit.getBoundingClientRect().top &&
        header.getBoundingClientRect().height < 100
      );
    }),
    'Mobile file actions should fit on a single row below the file name',
  );
  await screen('requests-mobile');
  await page.focus(last);
  await page.keyboard.press('Escape');
  await gone(requests);
  assert.ok(await page.$eval(badge, (node) => node === document.activeElement));
  await page.setViewport(desktop);
  await click('.repository-manage-branches');
  await visible(branches + ' .repository-branch-request');
  await visible(branches + ' .repository-branch-pipeline');
  assert.equal(
    await page.$$eval(branches + ' .repository-branch-request', (links) => links.length),
    1,
  );
  await click(options(branch));
  assert.equal(
    await page.$(branches + ' .repository-branch-actions button::-p-text(New MR)'),
    null,
  );
  assert.ok(
    await page.$(
      branches + ' [data-expanded=true] .repository-branch-pipeline[href*="pipeline=1234"]',
    ),
  );
  await screen('activity');
  await click(filter('Active'));
  await gone(options(second));
  assert.equal(await page.$$eval(branches + ' .repository-branch', (items) => items.length), 2);
  await click(filter('Stale'));
  await visible(options(second));
  await gone(options(branch));
  await fill(branches + ' input[type=search]', second);
  await click(options(second));
  assert.ok(
    await page.$(
      branches + ' [data-expanded=true] .repository-branch-pipeline[href*="pipeline=400"]',
    ),
  );
  assert.equal(await page.$(branches + ' .repository-branch-request'), null);
  await page.focus(branches + ' input[type=search]');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await click(filter('Active'));
  await page.setViewport(mobile);
  await fits(branches);
  await fits(branches + ' .repository-branches-list');
  await visible(options(branch));
  await fits(branches + ' .repository-branch-activity');
  await screen('activity-mobile');
  const mobileFilter = branches + ' .repository-branches-filter';
  await visible(mobileFilter);
  assert.equal(await value(mobileFilter), 'active');
  await page.select(mobileFilter, 'stale');
  await visible(options(second));
  await gone(options(branch));
  assert.equal(
    server.pages.length,
    3,
    'The branch list must use paginated collections, not per-row calls',
  );
  await page.keyboard.press('Escape');
  await gone(dialog);
  await page.setViewport(desktop);
  await click('.repository-create summary');
  await click('.repository-create button::-p-text(New file)');
  await fill(path, 'LICENSE');
  await visible(template + ' select:enabled');
  await page.select(template + ' select', JSON.stringify(['mit', null]));
  await visible(template + ' [role=alert]');
  await fill(path, '.gitignore');
  await visible(template + ' select:enabled');
  await page.select(template + ' select', JSON.stringify(['Node', null]));
  await page.select(template + ' select', JSON.stringify(['Node', 12]));
  await visible(template + ' button:enabled');
  server.delayed.resolve();
  await fill(editor, 'Keep this text');
  await click(template + ' button');
  const confirm = 'dialog[open]:not(.repository-remote)';
  await visible(confirm);
  await page.keyboard.press('Escape');
  await gone(confirm);
  assert.equal(await value(editor), 'Keep this text');
  await click(template + ' button');
  await click(confirm + ' footer button:last-child');
  await gone(confirm);
  assert.equal(await value(editor), content);
  await screen('template');
  await page.setViewport(mobile);
  await fits(dialog);
  await fits(template);
  await screen('template-mobile');
  await fill(dialog + ' [name=message]', 'Ignore build output');
  assert.equal(server.writes.length, 0);
  await click(dialog + ' button[type=submit]');
  await gone(dialog);
  assert.equal(server.writes.length, 1);
  assert.deepEqual(server.writes[0].actions, [
    { action: 'create', file_path: '.gitignore', content },
  ]);
  await page.setViewport(desktop);
  server.failNext = true;
  await page.goto(url(longFile));
  await click(badge);
  await visible(requests + ' [role=alert]');
  await click(requests + ' button');
  await visible(first);
  await click(first);
  await page.waitForFunction(() => location.pathname.endsWith('/merge-requests/7'));
  assert.deepEqual(server.errors, []);
  console.log(
    'Branch pipelines and MR links, activity filters, file MR pagination, template replacement, mobile and error recovery checks passed',
  );
} catch (error) {
  console.error(page.url(), server, await page.evaluate(() => document.body.innerText.slice(-520)));
  await screen('activity-failed');
  throw error;
} finally {
  server.delayed.resolve();
  await browser.close();
}
