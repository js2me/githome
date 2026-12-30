import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(14000);
  const errors = [],
    reads = [];
  const group = { id: 8, name: 'Team', path: 'team', full_path: 'team', visibility: 'private' };
  const platform = { ...group, id: 10, name: 'Platform', full_path: 'team/platform' };
  const billing = {
    id: 13,
    name: 'Billing',
    path_with_namespace: 'team/platform/billing',
    web_url: 'https://git.example.org/team/platform/billing',
    default_branch: 'main',
  };
  let deny = false;
  let refresh;
  page.on('pageerror', (err) => errors.push(err.message));
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'team',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://git.example.org',
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  });
  await mockProxy(page, '*/git-proxy/*', async (req) => {
    const url = new URL(req.url()),
      path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
    const params = Object.fromEntries(url.searchParams);
    const headers = {};
    let status = 200,
      data = [];
    if (path === '/user') data = { id: 1, name: 'Developer', username: 'dev' };
    if (path === '/groups/team') data = group;
    if (path === '/groups/8/subgroups') {
      if (refresh) await refresh.promise;
      data = refresh ? [{ ...platform, name: 'Platform UI' }] : [platform];
    }
    if (path === '/groups/10/projects') data = [billing];
    if (path === '/projects/13') data = billing;
    if (path.includes('/repository/')) status = 404;
    if (params.search && path.startsWith('/groups/8/')) {
      reads.push({ path, ...params });
      if (params.search === 'plat') {
        data = path.endsWith('descendant_groups') ? [{ ...platform, name: 'Latest platform' }] : [];
        return req.respond({
          status,
          headers,
          contentType: 'application/json',
          body: JSON.stringify(data),
        });
      }
      if (path.endsWith('descendant_groups')) {
        if (deny) status = 403;
        else data = [{ ...platform, id: 11, name: 'Billing', full_path: 'team/backend/billing' }];
      }
      if (path.endsWith('projects')) {
        if (params.page === '2') data = [billing];
        else {
          headers['X-Next-Page'] = '2';
          data = [
            { ...billing, id: 34, path_with_namespace: 'team/another/billing' },
            { ...billing, id: 35, path_with_namespace: 'shared/platform/billing' },
          ];
        }
      }
    }
    return req.respond({
      status,
      headers,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  const input = '.group-tree-search input';
  const links = '.group-tree-results .group-tree-link';
  const nested = '.group-tree-link[title="team/platform/billing"]';
  const summary = '.group-search-summary';
  const click = (selector) => page.locator(selector).click();
  await page.setViewport({ width: 1350, height: 780 });
  await page.goto(base + '/group/team?account=team');
  await click('.group-tree-toggle');
  await page.waitForSelector(nested);
  // A restored tree is already interactive before the server has returned
  // updated subgroup metadata. Keep its focused link in place during refresh.
  refresh = Promise.withResolvers();
  await page.reload({ waitUntil: 'domcontentloaded' });
  const platformLink = '.group-tree-link[title="team/platform"]';
  await page.waitForSelector(platformLink);
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector(platformLink + ':focus');
  refresh.resolve();
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.innerText.includes('Platform UI'),
    {},
    platformLink,
  );
  assert.ok(
    await page.$eval(platformLink, (el) => el === document.activeElement),
    'group focus survives a metadata refresh',
  );
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector(nested);
  assert.deepEqual(reads, []);
  await page.locator(input).fill('platform/billing');
  await click(summary + ' button');
  await page.waitForSelector('.group-tree-results ' + nested);
  assert.equal(await page.$$eval(links, (nodes) => nodes.length), 1);
  assert.equal(
    reads.filter(
      (v) =>
        v.path.endsWith('/projects') && v.include_subgroups === 'true' && v.with_shared === 'false',
    ).length,
    2,
  );
  assert.ok(reads.some((v) => v.path.endsWith('/descendant_groups') && v.all_available === 'true'));
  assert.ok(reads.every((v) => v.search === 'billing'));
  await page.focus(input);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.group-tree-toggle[aria-expanded=true]');
  await page.waitForSelector(nested);
  await page.locator(input).fill('plat');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.innerText.includes('Latest platform'),
    {},
    platformLink,
  );
  assert.ok(
    await page.$eval(platformLink, (el) => el === document.activeElement),
    'local match keeps focus while remote results arrive',
  );
  await page.focus(input);
  await page.keyboard.press('Escape');
  await page.waitForSelector(nested);
  await page.setViewport({ width: 320, height: 640 });
  deny = true;
  await page.locator(input).fill('bill');
  await page.waitForFunction(() =>
    document.querySelector('.group-search-summary')?.innerText.includes('unavailable'),
  );
  deny = false;
  await click(summary + ' button:first-of-type');
  await page.waitForSelector(links + '[title="team/backend/billing"]');
  await click(summary + ' button');
  await page.waitForSelector('.group-tree-results ' + nested);
  assert.equal(await page.$$eval(links, (nodes) => nodes.length), 3);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.focus(input);
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector(links + ':focus');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector(nested + ':focus');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/repository/13');
  assert.equal(new URL(page.url()).searchParams.get('account'), 'team');
  assert.equal(new URL(page.url()).searchParams.has('inGroup'), false);
  await page.goBack();
  await page.waitForSelector('.group-tree-results ' + nested);
  assert.equal(await page.$eval(input, (el) => el.value), 'bill');
  assert.deepEqual(errors, []);
  console.log(
    'Group search, pagination, keyboard, access errors, back navigation and mobile layout passed',
  );
} finally {
  await browser.close();
}
