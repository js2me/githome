// Run with node scripts/browser/review/management/filters.mjs.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { host, projectId, mrIid } from '../../../demo/navigation/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';

process.env.GITHOME_DEMO_PORT = '0';
const { server } = await import('../../../demo/navigation/server.mjs');
const base = 'http://127.0.0.1:' + server.httpServer.address().port;
const list = base + '/repository/' + projectId + '/merge-requests';
const project = '/git-proxy/' + host + '/api/v4/projects/' + projectId;
const users = ['Alice', 'Bob', 'Eve'].map((name, id) => ({
  id: id + 1,
  name,
  username: name.toLowerCase(),
}));
const requests = [];
const errors = [];
const trigger = 'main [data-mr-filters]';
const dialog = 'dialog.mr-list-filters[open]';
const summary = 'main [data-mr-filter-summary]';
const rows = 'main [data-mr-list-rows] > li > button';
let browser;
let page;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  page = await browser.newPage();
  page.setDefaultTimeout(9000);
  page.setDefaultNavigationTimeout(30000);
  page.on('pageerror', (err) => errors.push(err.message));
  await mockProxy(page, base + '/git-proxy/*', (req) => {
    const url = new URL(req.url());
    const path = url.pathname;
    const query = Object.fromEntries(url.searchParams);
    const json = (value, status = 200) =>
      req.respond({
        status,
        contentType: 'application/json',
        body: JSON.stringify(value),
      });
    if (req.method() === 'GET') {
      if (path === project + '/merge_requests' && query.per_page === '20') {
        requests.push(query);
        if (query.reviewer_username === 'nobody') return json([]);
      }
      if (path.endsWith('/members/all') || path.endsWith('/api/v4/users')) return json(users);
      if (path === project + '/labels')
        return json([
          { name: 'bug', color: '#f43521' },
          { name: 'team::UI', color: '#237dc1' },
        ]);
      if (path === project + '/milestones') return json([{ id: 44, title: 'v2.0' }]);
      if (path === project + '/repository/branches') {
        if (query.search === 'fork/work') return json({}, 403);
        return json([{ name: 'main', default: true }, { name: 'fix/date' }, { name: 'fix/time' }]);
      }
    }
    return req.continue().catch((error) => {
      if (!/Invalid InterceptionId|Target closed/i.test(error.message)) errors.push(error.message);
    });
  });
  const screenshot = (name) =>
    process.env.MR_FILTER_SHOTS
      ? page.screenshot({
          path: process.env.MR_FILTER_SHOTS + '/' + name + '.png',
        })
      : undefined;
  const press = (key) => page.keyboard.press(key);
  const click = (selector) => page.locator(selector).click();
  const open = async () => {
    await click(trigger);
    await page.waitForSelector(dialog + ' input[name=reviewer]', {
      visible: true,
    });
  };
  const field = (name) => dialog + ' [name=' + name + ']';
  const read = (name) => page.$eval(field(name), (el) => el.value);
  const submit = async () => {
    await click(dialog + ' button[type=submit]');
    await page.waitForSelector(dialog, { hidden: true });
  };
  const params = () => Object.fromEntries(new URL(page.url()).searchParams);
  const pick = async (name, term, answer, step = false) => {
    await page.focus(field(name));
    await page.keyboard.type(term);
    await page.waitForSelector(dialog + ' [role=option]');
    if (step) await press('ArrowDown');
    await press('Enter');
    if (name === 'labels') await press('Escape');
    assert.equal(await read(name), answer);
    assert.ok(await page.$(field(name) + ':focus[aria-expanded=false]'));
  };
  const fit = async () => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(
      await page.$eval(
        dialog,
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          el.scrollHeight <= el.clientHeight + 1 &&
          el.querySelector('.gh-dialog-body').scrollWidth <= el.clientWidth + 1,
      ),
    );
  };
  await page.setViewport({ width: 1350, height: 800 });
  await page.goto(list + '?account=navigation-demo', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForSelector(rows);
  await screenshot('initial');
  await page.type('main .mr-list-search input', '!' + mrIid);
  await press('Enter');
  await click('main button[aria-label^="Фильтр по автору"]');
  await page.type('main input[aria-label="Поиск по имени или логину"]', 'eve');
  await click('main ::-p-aria(Eve @eve[role="button"])');
  assert.equal(params().author, 'eve');
  assert.equal(params().q, '!' + mrIid);
  await open();
  await fit();
  await page.waitForSelector(field('reviewer') + ':focus');
  await pick('reviewer', '@ali', 'alice');
  await pick('assignee', 'Bob', 'bob');
  await pick('source_branch', 'fix/', 'fix/time', true);
  await pick('target_branch', 'main', 'main');
  await pick('milestone', 'v2', 'v2.0');
  await pick('labels', 'bug', '');
  await pick('labels', 'UI', '');
  await page.select(field('draft'), 'false');
  await page.select(field('order_by'), 'title');
  await click(field('sort'));
  assert.equal(params().reviewer, undefined);
  await screenshot('desktop');
  await submit();
  await page.waitForSelector(summary);
  await page.waitForSelector(trigger + ':focus');
  const saved = params();
  assert.deepEqual(saved, {
    account: 'navigation-demo',
    q: '!' + mrIid,
    author: 'eve',
    reviewer: 'alice',
    assignee: 'bob',
    source_branch: 'fix/time',
    target_branch: 'main',
    milestone: 'v2.0',
    labels: 'bug,team::UI',
    draft: 'false',
    order_by: 'title',
    sort: 'asc',
  });
  const query = requests.find((x) => x.state === 'opened' && x.reviewer_username === 'alice');
  assert.deepEqual(query, {
    'iids[]': String(mrIid),
    author_username: 'eve',
    reviewer_username: 'alice',
    'assignee_username[]': 'bob',
    source_branch: 'fix/time',
    target_branch: 'main',
    milestone: 'v2.0',
    labels: 'bug,team::UI',
    draft: 'false',
    order_by: 'title',
    sort: 'asc',
    state: 'opened',
    page: '1',
    per_page: '20',
  });
  await screenshot('summary');
  await click('main [data-mr-list-filter=mine]');
  await page.waitForSelector('main [data-mr-list-filter=mine][aria-pressed=true]');
  assert.equal(await page.$('main button[aria-label^="Фильтр по автору"]'), null);
  const mine = requests.find((x) => x.scope === 'created_by_me' && x.reviewer_username === 'alice');
  assert.equal(mine['assignee_username[]'], 'bob');
  assert.equal(mine.author_username, undefined);
  await click('main [data-mr-list-filter=opened]');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(rows);
  await open();
  assert.equal(await read('order_by'), 'title');
  assert.equal(await read('draft'), 'false');
  assert.equal(await read('source_branch'), 'fix/time');
  await click(dialog + ' footer .gh-btn-quiet');
  assert.equal(await read('draft'), '');
  assert.equal(await read('reviewer'), '');
  await press('Escape');
  await page.waitForSelector(dialog, { hidden: true });
  assert.deepEqual(params(), saved);
  await click(summary + ' button[title$="bug"]');
  assert.equal(params().labels, 'team::UI');
  assert.equal(params().assignee, 'bob');
  await click(rows);
  await page.waitForFunction(
    (iid) => location.pathname.endsWith('/merge-requests/' + iid),
    {},
    mrIid,
  );
  for (const key of Object.keys(saved))
    if (key !== 'account') assert.equal(params()[key], undefined);
  console.log(
    '✓ Keyboard, filters, MR counters, reload, cancel, removing one label and navigating to details',
  );
  await page.setViewport({
    width: 320,
    height: 610,
    isMobile: true,
    hasTouch: true,
  });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.goto(list + '?' + new URLSearchParams(saved), {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForSelector(rows);
  await screenshot('mobile-list');
  assert.ok(
    await page.$eval(
      'main .mr-list-search input',
      (el) => el.clientWidth >= 120 && el.scrollWidth <= el.clientWidth + 1,
    ),
  );
  const { left, right, y } = await page.$eval(summary + ' .mr-filter-chips', (el) => {
    const rect = el.getBoundingClientRect();
    return {
      left: Math.ceil(rect.left) + 8,
      right: Math.floor(rect.right) - 8,
      y: Math.round(rect.top + rect.height / 2),
    };
  });
  await page.touchscreen.touchStart(right, y);
  for (let x = right; x >= left; x -= 10) await page.touchscreen.touchMove(x, y);
  await page.touchscreen.touchEnd();
  await page.waitForFunction(() => document.querySelector('.mr-filter-chips').scrollLeft > 0);
  assert.deepEqual(params(), saved);
  await open();
  await fit();
  await screenshot('mobile-dialog');
  await click(dialog + ' footer .gh-btn-quiet');
  await page.locator(field('source_branch')).fill('fork/work');
  await page.waitForFunction(() =>
    document.querySelector('.mr-list-filters [role=status]')?.textContent.includes('подсказки'),
  );
  await press('Escape');
  await page.locator(field('reviewer')).fill('nobody');
  await press('Escape');
  await submit();
  await page.waitForFunction(() =>
    document.querySelector('main [role=status]')?.textContent.includes('ничего не найдено'),
  );
  assert.equal(params().source_branch, 'fork/work');
  await click('main [role=status] button');
  await page.waitForSelector(rows);
  assert.deepEqual(params(), { account: 'navigation-demo' });
  await screenshot('mobile-initial');
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.$eval('main .mr-list-search', (form) => {
      const compact = form.querySelector('.mr-list-compact-search');
      if (compact.clientWidth) return compact.scrollWidth <= compact.clientWidth + 1;
      const input = form.querySelector('input');
      const style = getComputedStyle(input);
      const width =
        input.getBoundingClientRect().width -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth);
      const context = document.createElement('canvas').getContext('2d');
      context.font = getComputedStyle(input, '::placeholder').font;
      return (
        input.matches(':placeholder-shown') &&
        context.measureText(input.placeholder).width <= width
      );
    }),
  );
  assert.deepEqual(errors, []);
  console.log('✓ Touch 320px, dark mode, unavailable suggestions, empty results and reset');
} catch (error) {
  if (page) {
    console.error(
      errors,
      page.url(),
      (await page.evaluate(() => document.body.innerText)).slice(-1200),
    );
    if (process.env.MR_FILTER_SHOTS)
      await page.screenshot({
        path: process.env.MR_FILTER_SHOTS + '/error.png',
      });
  }
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
