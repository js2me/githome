import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--renderer-process-limit=2'],
});
const page = await browser.newPage();
const errors = [];
const writes = [];
let reads = 0;
let projectLevel = 40;
let groupLevel = 50;
let accessStatus = 200;
const admin = { id: 1, name: 'Team Admin', username: 'admin' };
const project = {
  id: 77,
  name: 'Demo',
  path: 'demo',
  path_with_namespace: 'team/demo',
  web_url: 'https://git.example/team/demo',
  default_branch: 'main',
};
const group = { id: 8, name: 'Team', path: 'team', full_path: 'team', parent_id: null };
const pending = [
  {
    id: 9,
    name: 'Terry',
    username: 'terry',
    requested_at: '2026-12-20T16:05:07Z',
    state: 'active',
  },
  { id: 10, name: 'Sam', username: 'sam', requested_at: '2026-12-19T14:05:07Z', state: 'active' },
  {
    id: 11,
    name: 'Locked User',
    username: 'locked',
    requested_at: '2026-12-21T12:03:00Z',
    state: 'active',
    locked: true,
  },
];
const projectQueue = [...pending];
const groupQueue = [{ ...pending[1] }];
const members = [];
const tab = '[data-team-filter=request]';
const row = (id) => '[data-request-id="' + id + '"]';
const dialog = 'dialog[open]';
const role = dialog + ' select[name=access_level]';
const confirm = dialog + ' button[type=submit]';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const read = (selector) => page.$eval(selector, (el) => el.innerText);
const options = () => page.$$eval(role + ' option', (items) => items.map((el) => el.value));
const waitForMessage = (message) =>
  page.waitForFunction(
    (message) => document.querySelector('section[aria-label=Team]')?.innerText.includes(message),
    {},
    message,
  );
const cancel = async () => {
  await page.keyboard.press('Escape');
  await gone(dialog);
};
const fits = async (selector) =>
  assert.ok(
    await page.$eval(
      selector,
      (node) =>
        node.scrollWidth <= node.clientWidth &&
        node.getBoundingClientRect().right <= innerWidth &&
        document.body.scrollWidth <= innerWidth,
    ),
  );
try {
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.setViewport({ width: 1200, height: 720 });
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'fixture',
      provider: 'gitlab',
      gitlabUrl: 'https://git.example',
      gitToken: 'test',
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  });
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1] ?? '';
    const method = request.method();
    const send = (data, status = 200, headers = {}) =>
      request.respond({
        body: data === null ? '' : JSON.stringify(data),
        status,
        contentType: 'application/json',
        headers,
      });
    if (path && method !== 'GET') writes.push([method, path + url.search]);
    if (path === '/user') return send(admin);
    if (path === '/projects/77')
      return send({ ...project, permissions: { group_access: { access_level: projectLevel } } });
    if (path === '/groups/8' || path === '/groups/team') return send(group);
    if (path.endsWith('/members') || path.endsWith('/members/all'))
      return send([
        { ...admin, access_level: path.startsWith('/groups') ? groupLevel : projectLevel },
        ...members,
      ]);
    if (path === '/groups/8/members/all/1') return send({ ...admin, access_level: groupLevel });
    if (path.includes('/access_requests')) {
      const queue = path.startsWith('/groups/') ? groupQueue : projectQueue;
      if (method === 'GET') {
        reads++;
        if (accessStatus !== 200) return send({ message: 'sensitive response' }, accessStatus);
        if (url.searchParams.get('page') === '2') return send(queue.slice(1));
        return send(queue.slice(0, 1), 200, queue.length > 1 ? { 'X-Next-Page': '2' } : {});
      }
      const index = queue.findIndex(
        (item) => path.endsWith('/' + item.id + '/approve') || path.endsWith('/' + item.id),
      );
      if (index === -1) return send({}, 404);
      const [item] = queue.splice(index, 1);
      if (method === 'DELETE') return send(null, 204);
      const approved = { ...item, access_level: Number(url.searchParams.get('access_level')) };
      members.push(approved);
      return send(approved);
    }
    return send([]);
  });
  await page.goto(base + '/repository/77/team');
  await click(tab);
  await visible(row(10));
  assert.equal(reads, 2);
  assert.deepEqual(
    await page.$$eval('[data-request-id]', (rows) =>
      rows.map((el) => Number(el.dataset.requestId)),
    ),
    [10, 9, 11],
  );
  assert.ok(
    await page.$eval(row(11) + ' button[aria-label^=Approve]', (button) => button.disabled),
  );
  const query = 'input[aria-label="Search requests by name or username"]';
  await page.locator(query).fill('@sam');
  await gone(row(9));
  await click(row(10) + ' button[aria-label^=Approve]');
  await visible(role);
  assert.match(await read(dialog), /@sam.*#10/);
  assert.match(await read(dialog), /team\/demo/);
  assert.ok(await page.$eval(confirm, (button) => button.disabled));
  assert.deepEqual(await options(), ['', '10', '15', '20', '25', '30', '40']);
  await page.select(role, '20');
  await cancel();
  assert.equal(writes.length, 0);
  await click(row(10) + ' button[aria-label^=Approve]');
  await page.select(role, '20');
  pending[1].requested_at = '2026-12-25T10:00:00Z';
  await click(confirm);
  await gone(dialog);
  await waitForMessage('permissions changed');
  await visible(row(10));
  assert.equal(writes.length, 0);
  await click(row(10) + ' button[aria-label^=Approve]');
  await page.select(role, '20');
  await page.$eval(confirm, (button) => {
    button.click();
    button.click();
  });
  await gone(dialog);
  await waitForMessage('Access granted');
  assert.deepEqual(writes, [['PUT', '/projects/77/access_requests/10/approve?access_level=20']]);
  await click('[data-team-filter=all]');
  await visible('tbody tr');
  assert.match(await read('tbody'), /Sam/);
  await click(tab);
  await visible(row(9));
  await click(row(9) + ' button[aria-label^=Decline]');
  await visible(confirm);
  assert.match(await read(dialog), /@terry/);
  assert.equal(await page.$(role), null);
  await cancel();
  assert.equal(writes.length, 1);
  await click(row(9) + ' button[aria-label^=Decline]');
  await click(confirm);
  await gone(dialog);
  await waitForMessage('Access request declined');
  await visible(row(11));
  assert.deepEqual(writes.at(-1), ['DELETE', '/projects/77/access_requests/9']);

  accessStatus = 403;
  await click('[data-team-refresh]');
  await gone(tab);
  await visible('tbody tr');
  accessStatus = 200;
  projectLevel = 30;
  const before = reads;
  await page.reload();
  await visible('tbody tr');
  assert.equal(await page.$(tab), null);
  assert.equal(reads, before);

  await page.setViewport({ width: 320, height: 640 });
  const openMobileQueue = async () => {
    await visible('select.team-filter-select');
    await page.waitForSelector('select.team-filter-select option[value=request]');
    await page.select('select.team-filter-select', 'request');
  };
  await page.goto(base + '/group/team');
  await click('.group-workspace button[aria-label=Team]');
  await openMobileQueue();
  await visible(row(10));
  await fits('section[aria-label=Team]');
  await click(row(10) + ' button[aria-label^=Approve]');
  await visible(role);
  assert.deepEqual(await options(), ['', '5', '10', '15', '20', '25', '30', '40', '50']);
  await page.select(role, '50');
  await visible(dialog + ' [role=status]');
  await fits(dialog);
  groupLevel = 40;
  await click(confirm);
  await gone(dialog);
  await gone(tab);
  await visible('tbody tr');
  await waitForMessage('permissions changed');
  assert.equal(writes.length, 2);
  groupLevel = 50;
  await page.reload();
  await click('.group-workspace button[aria-label=Team]');
  await openMobileQueue();
  await click(row(10) + ' button[aria-label^=Approve]');
  await page.select(role, '10');
  await click(confirm);
  await gone(dialog);
  await waitForMessage('No pending access requests');
  assert.deepEqual(writes.at(-1), ['PUT', '/groups/8/access_requests/10/approve?access_level=10']);
  assert.equal(writes.length, 3);
  assert.deepEqual(errors, []);
  console.log(
    'Team access requests, role safeguards, pagination, confirmation and 320px layout passed',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes,
    await page.evaluate(() => document.querySelector('section[aria-label=Team]')?.innerText),
  );
  throw error;
} finally {
  await browser.close();
}
