import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { createFixture, host } from '../bulk/fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const data = createFixture();
const errors = [];
const requests = [];
const list = base + '/repository/77/merge-requests?account=filters&author=tim';
const rows = 'main [data-mr-list-rows] > li > button';
const summary = 'main [data-mr-filter-summary]';
const trigger = 'main [data-mr-filters]';
const dialog = 'dialog.mr-list-filters[open]';
const search = 'main .mr-list-search input';
const field = (name) => dialog + ' [name=' + name + ']';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
const key = (key) => page.keyboard.press(key);
const params = () => new URL(page.url()).searchParams;
const read = (name) => page.$eval(field(name), (el) => el.value);
const panel = async (name) => {
  const selector = dialog + ' [data-filter-panel=' + name + ']';
  await click(selector);
  await visible(selector + '[aria-pressed=true]');
};
const fill = async (name, value) => {
  await page.locator(field(name)).fill(value);
  if (await page.$(field(name) + '[aria-expanded=true]')) await key('Escape');
};
const setDate = (name, value) =>
  page.$eval(
    field(name),
    (node, value) => {
      node.value = value;
      node.dispatchEvent(new Event('change', { bubbles: true }));
    },
    value,
  );
const open = async () => {
  await click(trigger);
  await visible(field('reviewer'));
};
const submit = () => click(dialog + ' button[type=submit]');
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-filters-' + name + '.webp' });
};
const fit = async () => {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(
    await page.$eval(dialog, (el) =>
      [
        el,
        ...el.querySelectorAll(
          '.gh-dialog-body,.gh-dialog-foot,.gh-dialog-head,.mr-filter-panels,.mr-filter-panels button,fieldset',
        ),
      ]
        .filter((node) => node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.className),
    ),
    [],
  );
  assert.equal(
    await page.$eval(dialog, (el) => {
      const rect = el.querySelector('footer').getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight + 1 && el.scrollHeight <= el.clientHeight + 1;
    }),
    true,
  );
};

let step = 'load the project list';
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/src/'))
      errors.push(response.status() + ' ' + response.url());
  });
  await page.setViewport({ width: 1360, height: 830 });
  await page.emulateTimezone('Europe/Paris');
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        id: 'filters',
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
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    if (
      request.method() === 'GET' &&
      url.pathname.endsWith('/projects/77/merge_requests') &&
      url.searchParams.get('per_page') === '20'
    )
      requests.push(url.searchParams);
    return data.handle(request);
  });
  await page.goto(list, { waitUntil: 'domcontentloaded' });
  await visible(rows);
  await page.type(search, 'session');
  await key('Enter');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('q') === 'session');
  await visible(rows);
  step = 'presence by keyboard and multiple users';
  await open();
  await visible(field('reviewer') + ':focus');
  await key('ArrowDown');
  await visible(dialog + ' [data-filter-presence=Any]');
  await key('Tab');
  await visible(dialog + ' [data-filter-presence=Any]:focus');
  await key('Tab');
  await key('Enter');
  await visible(field('reviewer') + ':focus[aria-expanded=false]');
  await page.type(field('assignee'), '@al');
  await visible(dialog + ' [role=option]');
  await key('Enter');
  await page.keyboard.type(',@mi');
  await visible(dialog + ' [role=option]');
  await key('Enter');
  assert.equal(await read('assignee'), 'alice,mia');
  await click(field('labels'));
  await click(dialog + ' [data-filter-presence=Any]');
  await fit();
  await screen('basic');
  step = 'approval filters, validation and search scope';
  await panel('more');
  await page.select(field('search_in'), 'title,description');
  await page.select(field('scope'), 'reviews_for_me');
  await fill('approved_by', 'a,b,c,d,e,f');
  await submit();
  await visible(dialog + ' [role=alert]');
  assert.equal(params().get('scope'), null);
  await fill('approved_by', '@alice,@tim');
  await fill('approver_ids', '21,22');
  await fill('merge_user', '@mia');
  await fill('reaction', 'eyes');
  await fill('environment', 'review/a+b c');
  await hidden(dialog + ' [role=alert]');
  await fit();
  await screen('people');
  step = 'local dates, validation and time zones';
  await panel('dates');
  await setDate('created_after', '2026-03-15T10:05:00');
  await setDate('created_before', '2026-03-05T10:00:00');
  await submit();
  await visible(dialog + ' [role=alert]');
  await setDate('created_before', '2026-05-15T10:30:20');
  await hidden(dialog + ' [role=alert]');
  await setDate('deployed_after', '2026-05-15T12:00:00');
  await fit();
  await screen('dates');
  step = 'exclusions and exact GitLab URL';
  await panel('exclude');
  await fill('not_author', '@bob');
  await fill('not_reviewer', '@tim');
  await fill('not_assignee', '@kelly,@jane');
  await fill('not_labels', 'urgent,blocked');
  await fill('not_milestone', 'release 2.0');
  await fill('not_reaction', 'thumbsdown');
  await fit();
  await screen('exclude');
  await submit();
  await hidden(dialog);
  await visible(summary);
  await visible(rows);
  const query = requests.findLast((item) => item.get('scope') === 'reviews_for_me');
  assert.ok(query);
  assert.equal(query.has('reviewer_username'), false);
  assert.deepEqual(query.getAll('assignee_username[]'), ['alice', 'mia']);
  assert.deepEqual(query.getAll('approved_by_usernames[]'), ['alice', 'tim']);
  assert.deepEqual(query.getAll('approver_ids[]'), ['21', '22']);
  assert.deepEqual(query.getAll('not[assignee_username][]'), ['kelly', 'jane']);
  for (const [name, value] of Object.entries({
    author_username: 'tim',
    search: 'session',
    in: 'title,description',
    state: 'opened',
    reviewer_id: 'None',
    labels: 'Any',
    merge_user_username: 'mia',
    my_reaction_emoji: 'eyes',
    environment: 'review/a+b c',
    created_after: '2026-03-15T09:05:00.000Z',
    created_before: '2026-05-15T08:30:20.000Z',
    deployed_after: '2026-05-15T10:00:00.000Z',
    'not[author_username]': 'bob',
    'not[reviewer_username]': 'tim',
    'not[labels]': 'urgent,blocked',
    'not[milestone]': 'release 2.0',
    'not[my_reaction_emoji]': 'thumbsdown',
  }))
    assert.equal(query.get(name), value, name);
  await screen('summary');
  step = 'switch to authored MRs and clear one person without changing other filters';
  const roleCount = () => page.$$eval(summary + ' .mr-filter-chips button', (nodes) => nodes.length);
  const initial = await roleCount();
  await click('[data-mr-list-filter=mine]');
  await visible('[data-mr-list-filter=mine][aria-pressed=true]');
  assert.equal(await roleCount(), initial - 1);
  await click('[data-mr-list-filter=opened]');
  assert.equal(await roleCount(), initial);
  await click(summary + ' button[title$="@mia"]');
  assert.equal(params().get('assignee'), 'alice');
  assert.equal(params().get('approved_by'), 'alice,tim');
  assert.equal(params().get('scope'), 'reviews_for_me');
  const saved = page.url();
  step = 'mobile and dark mode, restoration and reset';
  await page.setViewport({ width: 320, height: 610, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.goto(saved, { waitUntil: 'domcontentloaded' });
  await visible(rows);
  await open();
  for (const name of ['basic', 'more', 'dates', 'exclude']) {
    await panel(name);
    await fit();
    await screen('mobile-' + name);
    if (name === 'basic') assert.equal(await read('assignee'), 'alice');
    if (name === 'more') assert.equal(await read('approved_by'), 'alice,tim');
    if (name === 'dates') assert.equal(await read('created_before'), '2026-05-15T10:30:20');
    if (name === 'exclude') assert.equal(await read('not_labels'), 'urgent,blocked');
  }
  await click(dialog + ' footer .gh-btn-quiet');
  await key('Escape');
  await hidden(dialog);
  assert.equal(page.url(), saved);
  await click(summary + ' > button');
  await hidden(summary);
  assert.deepEqual(Object.fromEntries(params()), { account: 'filters' });
  assert.deepEqual(data.writes, []);
  assert.deepEqual(errors, []);
  console.log('MR advanced filters passed', lang);
} catch (error) {
  console.error(
    step,
    page.url(),
    await page.evaluate(() => [
      document.activeElement?.outerHTML.slice(0, 360),
      document.body.innerText.slice(-2100),
    ]),
    requests.slice(-2),
    errors,
  );
  await screen('failure');
  throw error;
} finally {
  await browser.close();
}
