import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { createFixture } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const data = createFixture();
const errors = [];
const url = base + '/group/team%2Fapps?account=group';
const tree = '.group-tree-search input';
const rows = 'main [data-mr-list-rows] > li > button';
const row = (project, iid) =>
  rows + '[data-workspace-href^="/repository/' + project + '/merge-requests/' + iid + '?account=group"]';
const dialog = 'dialog.mr-list-filters[open]';
const field = (name) => dialog + ' [name=' + name + ']';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
const key = (key) => page.keyboard.press(key);
const params = () => new URL(page.url()).searchParams;
const lists = () =>
  data.reads.filter(({ path }) => path === '/groups/13/merge_requests').map(({ params }) => params);
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-group-' + name + '.webp' });
};
const fit = async () => {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(
    await page.$$eval(
      '.group-workspace,.group-view-switch,.group-view-switch button,.group-requests,[data-mr-list-rows] > li',
      (nodes) =>
        nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.className),
    ),
    [],
  );
};
let step = 'open a nested group and start a tree search';
try {
  page.setDefaultTimeout(12500);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/src/'))
      errors.push(response.status() + ' ' + response.url());
  });
  await page.setViewport({ width: 1380, height: 830 });
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        id: 'group',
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
    data.host,
    lang,
  );
  await mockProxy(page, '*/git-proxy/*', data.handle);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await visible(tree);
  await visible('[data-group-projects][aria-pressed=true]');
  assert.equal(lists().length, 0);
  await screen('projects');
  await page.locator(tree).fill('session');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('inGroup') === 'session');
  step = 'paginate and disambiguate matching IIDs without per-project requests';
  await click('[data-group-mrs]');
  await visible('[data-group-mrs][aria-pressed=true]');
  await hidden(tree);
  await visible(row(77, 7));
  await visible(row(78, 7));
  await visible(row(79, 31));
  assert.equal(params().has('inGroup'), false);
  assert.equal(params().get('tab'), 'merge-requests');
  assert.equal(await page.$('[data-bulk-toggle]'), null);
  assert.equal(
    await page.$eval('[data-mr-list-filter=opened] [data-mr-list-count]', (el) => el.textContent),
    '3',
  );
  assert.match(await page.$eval(row(77, 7), (el) => el.parentElement.innerText), /team\/apps\/session!7/);
  assert.match(
    await page.$eval(row(78, 7), (el) => el.parentElement.innerText),
    /team\/apps\/web\/payments!7/,
  );
  assert.deepEqual(
    lists().map((p) => p.get('page')),
    ['1', '2'],
  );
  assert.ok(lists().every((p) => p.get('state') === 'opened' && !p.has('scope')));
  assert.equal(
    data.reads.some(({ path }) => path.includes('/award_emoji')),
    false,
  );
  await fit();
  await screen('desktop');
  await page.focus(row(77, 7));
  await key('ArrowDown');
  await visible(row(78, 7) + ':focus');
  step = 'group suggestions, source and archived project filters';
  await click('[data-mr-filters]');
  for (const name of ['reviewer', 'labels', 'milestone', 'source_branch']) {
    await click(field(name));
    await visible(dialog + ' [role=option]');
    await key('Escape');
  }
  for (const suffix of ['members/all', 'labels', 'milestones'])
    assert.ok(data.reads.some(({ path }) => path === '/groups/13/' + suffix));
  assert.equal(
    data.reads.some(({ path }) => path === '/groups/13/repository/branches'),
    false,
  );
  await click(dialog + ' [data-filter-panel=more]');
  await page.locator(field('source_project_id')).fill('0');
  await click(dialog + ' button[type=submit]');
  await visible(dialog + ' [role=alert]');
  await page.locator(field('source_project_id')).fill('pay');
  await visible(dialog + ' [role=option]');
  await key('Enter');
  assert.equal(await page.$eval(field('source_project_id'), (el) => el.value), '78');
  await click(field('non_archived'));
  await page.select(field('search_in'), 'description');
  await hidden(dialog + ' [role=alert]');
  await screen('filters');
  await click(dialog + ' button[type=submit]');
  await hidden(dialog);
  await visible(row(78, 7));
  await hidden(row(77, 7));
  assert.equal(lists().at(-1).get('non_archived'), 'false');
  assert.equal(lists().at(-1).get('source_project_id'), '78');
  await page.type('main .mr-list-search input', '!7');
  await key('Enter');
  await visible(row(78, 7));
  const query = lists().at(-1);
  assert.equal(query.get('search'), '!7');
  assert.equal(query.get('in'), 'description');
  assert.equal(query.has('iids[]'), false);
  const saved = params().toString();
  step = 'restore tree search and group list settings independently';
  await click('[data-group-projects]');
  await visible(tree);
  assert.equal(await page.$eval(tree, (el) => el.value), 'session');
  assert.deepEqual(Object.fromEntries(params()), { account: 'group', inGroup: 'session' });
  await click('[data-group-mrs]');
  await visible(row(78, 7));
  assert.deepEqual(Object.fromEntries(params()), Object.fromEntries(new URLSearchParams(saved)));
  await click('[data-mr-list-filter=merged]');
  await visible(row(78, 9));
  await click('[data-mr-list-filter=opened]');
  await visible(row(78, 7));
  step = 'open the right project and restore the filtered list with Back';
  await click(row(78, 7));
  await page.waitForFunction(() => location.pathname === '/repository/78/merge-requests/7');
  assert.deepEqual(Object.fromEntries(params()), { account: 'group' });
  await page.goBack();
  await visible(row(78, 7));
  assert.equal(params().get('source_project_id'), '78');
  await page.setViewport({ width: 320, height: 660, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await visible(row(78, 7));
  await fit();
  await screen('mobile-filtered');
  await click('main [data-mr-filter-summary] > button');
  await visible(row(77, 7));
  await fit();
  await screen('mobile');
  step = 'denied read, manual retry and link opening from the command bar';
  data.denied = true;
  await click('[data-mr-list-filter=closed]');
  await visible('.group-requests [role=alert] button');
  data.denied = false;
  await click('.group-requests [role=alert] button');
  await visible(row(77, 12));
  await page.setViewport({ width: 1380, height: 830 });
  await click('.workbench-command');
  await visible('dialog[open][aria-labelledby="command-palette-title"]');
  await page.keyboard.type(
    'https://' +
      data.host +
      '/groups/team/apps/-/merge_requests?state=merged&source_project_id=78&assignee_username[]=alice&assignee_username[]=tim',
  );
  await key('Enter');
  await visible(row(78, 9));
  assert.equal(params().get('tab'), 'merge-requests');
  assert.equal(params().get('assignee'), 'alice,tim');
  assert.deepEqual(lists().at(-1).getAll('assignee_username[]'), ['alice', 'tim']);
  assert.deepEqual(data.writes, []);
  assert.deepEqual(errors, []);
  console.log('Group MR list passed', lang);
} catch (error) {
  console.error(
    step,
    page.url(),
    await page.evaluate(() => document.body.innerText.slice(-2000)),
    data.reads.slice(-6),
    errors,
  );
  await screen('failure');
  throw error;
} finally {
  await browser.close();
}
