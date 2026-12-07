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
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:connections', JSON.stringify({
      activeId: 'analytics',
      items: [{ id: 'analytics', provider: 'gitlab', gitlabUrl: 'https://gitlab.example', gitToken: 'test-token' }],
    }));
  });

  const day = 86_400_000;
  const date = (daysAgo) => new Date(Date.now() - daysAgo * day).toISOString();
  const requests = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    iid: index + 1,
    title: index % 2 === 0 ? `APP-12 Improve layout ${index}` : `Update docs ${index}`,
    state: 'merged',
    source_branch: `feature-${index}`,
    target_branch: index % 3 ? 'main' : 'release',
    author: index % 2 === 0 ? { id: 1, name: 'Alice', username: 'alice' } : { id: 2, name: 'Bob', username: 'bob' },
    updated_at: date(0),
    merged_at: date(index),
    created_at: date(index + 1),
    changes_count: index === 2 ? '1000+' : String(index + 1),
  }));
  requests[1].changes_count = undefined;
  requests.push({ ...requests[0], id: 25, iid: 25, title: 'Outside merge window', merged_at: date(200), changes_count: undefined });
  const detailCalls = [];
  const project = { id: 77, name: 'Demo', path_with_namespace: 'group/demo', default_branch: 'main', web_url: 'https://gitlab.example/group/demo' };

  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/git-proxy\/gitlab\.example\/api\/v4/, '');
    const send = (data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/user' || path === '/users/1') return send({ id: 1, name: 'Alice', username: 'alice' });
    if (path === '/projects/77') return send(project);
    if (path === '/projects/77/repository/commits') return send(
      [0, 0, 1, 2, 2, 2, 3, 4, 5, 5, 6, 9, 9, 10].filter((daysAgo) =>
        date(daysAgo) >= url.searchParams.get('since'),
      ).map((daysAgo, index) => ({ id: `commit-${index}`, committed_date: date(daysAgo) })),
    );
    if (path === '/projects/77/merge_requests') return send(url.searchParams.get('state') === 'merged' ? requests : []);
    const iid = /^\/projects\/77\/merge_requests\/(\d+)$/.exec(path)?.[1];
    if (iid) {
      if (url.searchParams.has('with_stats')) {
        detailCalls.push(Number(iid));
        return send({ message: 'File stats unavailable' }, 403);
      }
      return send(requests.find((request) => request.iid === Number(iid)));
    }
    return send([]);
  });

  const aria = (name, role = 'button') => `::-p-aria([name=${JSON.stringify(name)}][role="${role}"])`;
  const click = (name) => page.locator(aria(name)).click();
  const rowCount = (count) => page.waitForFunction((count) =>
    document.querySelectorAll('.analytics-requests tbody tr').length === count, {}, count);
  const firstRequest = (iid) => page.waitForFunction((iid) =>
    document.querySelector('.analytics-request-link span')?.textContent === `!${iid}`, {}, iid);
  await page.goto(`${base}/repository/77/analytics?account=analytics`);
  await page.waitForSelector('.analytics-chart canvas');
  await rowCount(10);
  const profileTrigger = 'button[aria-haspopup="dialog"]';
  await page.waitForSelector(`.analytics-requests ${profileTrigger}`);
  const analyticsUrl = page.url();
  await page.locator(`.analytics-rank ${profileTrigger}`)
    .filter(button => button.textContent.includes('Alice')).click();
  const profile = '[role="dialog"][aria-label="User profile"]';
  await page.waitForFunction((profile) =>
    document.querySelector(`${profile} h2`)?.textContent.trim() === 'Alice', {}, profile);
  assert.equal(page.url(), analyticsUrl);
  await page.keyboard.press('Escape');
  await page.waitForSelector(profile, { hidden: true });
  await page.waitForFunction(() => document.querySelector('.analytics-metric[data-tone=pink] .analytics-metric-hint')?.textContent.includes('11 of 12'));
  assert.equal(await page.$eval('.analytics-donut strong', (element) => element.textContent), '50%');
  assert.ok(detailCalls.length > 0 && detailCalls.every((iid) => iid === 2));

  await click('Next page');
  await rowCount(2);
  await firstRequest(11);
  await click('Previous page');
  await firstRequest(1);
  await page.select('.analytics-requests select', 'files');
  await firstRequest(3);
  await page.locator('.analytics-jira-legend button:first-child').click();
  await rowCount(6);
  assert.equal(await page.$eval('.analytics-filters label:last-child select', (select) => select.value), 'with');
  assert.equal(await page.$eval('.analytics-donut strong', (element) => element.textContent), '50%');
  await click('Reset filters');
  await page.select('.analytics-filters label:nth-child(3) select', 'release');
  await rowCount(4);
  await click('Author: Alice');
  await rowCount(2);
  await page.waitForSelector('.analytics-rank', { hidden: true });
  assert.equal(await page.$eval('.analytics-grid-details', (element) =>
    Math.abs(element.firstElementChild.getBoundingClientRect().width - element.getBoundingClientRect().width) < 1), true);
  await click('Reset filters');
  await page.waitForSelector('.analytics-rank');
  await page.locator('.analytics-search input').fill('!1');
  await rowCount(1);
  await firstRequest(1);
  await page.locator('.analytics-search input').fill('no matching request');
  await rowCount(0);
  await page.waitForFunction(() => document.querySelector('.analytics-requests .analytics-empty')?.textContent.includes('No merge requests match'));
  await click('Last 7 days');
  await rowCount(7);
  assert.equal(await page.$eval('.analytics-activity .analytics-segment button:first-child', (button) => button.getAttribute('aria-pressed')), 'true');
  await click('Weeks');
  assert.equal(await page.$eval('.analytics-activity .analytics-segment button:last-child', (button) => button.getAttribute('aria-pressed')), 'true');

  for (const width of [390, 900, 1280, 1920]) {
    await page.setViewport({ width, height: 900 });
    await page.waitForFunction(() => {
      const dashboard = document.querySelector('.analytics-dashboard');
      return dashboard?.scrollWidth <= dashboard?.clientWidth + 1;
    });
  }
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.waitForSelector('html.dark');
  await click('Days');
  if (process.env.SCREENSHOT) {
    await page.setViewport({ width: 1280, height: 1040 });
    await new Promise((resolve) => setTimeout(resolve, 450));
    await page.screenshot({ path: process.env.SCREENSHOT, fullPage: true });
  }
  await page.locator('.analytics-issue-keys button').filter((element) => element.textContent === 'APP-12').click();
  await rowCount(4);
  await page.locator('.analytics-request-link').filter((element) => element.textContent.startsWith('!3')).click();
  await page.waitForFunction(() => /\/merge_requests\/3(?:\?|$|\/)/.test(location.href) || /\/merge-requests\/3(?:\?|$|\/)/.test(location.href));
  assert.deepEqual(errors, []);
  console.log('Analytics dashboard browser check passed.');
} finally {
  await browser.close();
}
