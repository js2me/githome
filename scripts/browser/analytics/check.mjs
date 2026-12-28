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

  const secondProject = { ...project, id: 78, name: 'Second', path_with_namespace: 'group/second', web_url: 'https://gitlab.example/group/second' };
  const userRequests = [
    ...requests.filter((request) => request.author.id === 1).map((request) => ({ ...request, project_id: 77 })),
    { ...requests[0], id: 100, iid: 1, project_id: 78, title: 'Second project change' },
  ];
  const remainingProjects = Promise.withResolvers();
  let holdCommits = false;

  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/git-proxy\/gitlab\.example\/api\/v4/, '');
    const send = (data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/user' || path === '/users/1') return send({ id: 1, name: 'Alice', username: 'alice', email: 'alice@example.com' });
    if (path === '/users/2') return send({ id: 2, name: 'Bob', username: 'bob', public_email: 'bob@example.com' });
    if (path === '/user/emails') return send([{ id: 1, email: 'alice-work@example.com', confirmed_at: date(10) }]);
    if (path === '/users/1/contributed_projects') return send([project]);
    if (path === '/users/2/contributed_projects') return send([secondProject]);
    if (path === '/projects' && url.searchParams.get('membership') === 'true' && url.searchParams.get('per_page') === '100') {
      if (url.searchParams.get('page') === '1') return request.respond({
        status: 200, contentType: 'application/json', body: JSON.stringify([project]), headers: { 'X-Next-Page': '2' },
      });
      await remainingProjects.promise;
      return send([secondProject]);
    }
    if (path === '/projects') return send([project, secondProject]);
    if (path === '/projects/78') return send(secondProject);
    if (path === '/merge_requests' && url.searchParams.get('scope') === 'all' && url.searchParams.get('state') === 'merged') {
      return send(url.searchParams.get('author_id') === '1'
        ? userRequests
        : [{ ...requests[1], project_id: 78 }]);
    }
    if (path === '/projects/78/repository/commits' && holdCommits) {
      holdCommits = false;
      return;
    }
    if (path === '/projects/78/repository/commits') return send([
      { id: 'commit-0', author_email: 'alice@example.com', committed_date: date(0) },
      { id: 'second-a', author_email: 'alice-work@example.com', committed_date: date(1) },
      { id: 'second-b', author_email: 'bob@example.com', committed_date: date(1) },
    ]);
    if (path === '/projects/77') return send(project);
    if (path === '/projects/77/repository/commits') return send(
      [0, 0, 1, 2, 2, 2, 3, 4, 5, 5, 6, 9, 9, 10].filter((daysAgo) =>
        date(daysAgo) >= url.searchParams.get('since'),
      ).map((daysAgo, index) => ({ id: `commit-${index}`, author_email: index === 0 ? 'alice@example.com' : 'bob@example.com', committed_date: date(daysAgo) })),
    );
    if (path === '/projects/77/merge_requests') return send(url.searchParams.get('state') === 'merged' ? requests : []);
    if (path === '/projects/78/merge_requests/1') return send(userRequests.at(-1));
    if (path === '/projects/78/merge_requests/2') return send({ ...requests[1], project_id: 78, changes_count: '2' });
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
  const legend = await page.$$('.analytics-jira-legend button');
  const metrics = await page.$$('.analytics-metric');
  const buckets = await page.$$('.analytics-histogram li');
  assert.equal(legend.length, 2);
  assert.equal(metrics.length, 5);
  assert.equal(buckets.length, 5);
  await legend[0].click();
  await rowCount(6);
  assert.equal(await page.$eval('.analytics-filters label:last-child select', (select) => select.value), 'with');
  assert.equal(await page.$eval('.analytics-donut strong', (element) => element.textContent), '50%');
  await click('Reset filters');
  await page.select('.analytics-filters label:nth-child(3) select', 'release');
  await rowCount(4);
  assert.deepEqual(await page.evaluate((...buttons) =>
    buttons.map(button => button.querySelector('strong').textContent), ...legend), ['2', '2']);
  assert.equal(await metrics[1].$eval('strong', node => node.textContent), '4');
  await page.click('button[aria-label="Settings"]');
  const language = 'dialog[open] select';
  await page.waitForSelector(language);
  await page.select(language, 'ru');
  assert.deepEqual(await page.evaluate((...buttons) =>
    buttons.map(button => button.querySelector('span').textContent), ...legend), ['С Jira-ID', 'Без Jira-ID']);
  assert.ok(await page.evaluate((...nodes) => nodes.every(node => node.isConnected),
    ...legend, ...metrics, ...buckets));
  await page.select(language, 'en');
  await page.keyboard.press('Escape');
  await page.waitForSelector(language, { hidden: true });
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
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${base}/?account=analytics`);
  await page.waitForSelector('.home-activity-trigger');
  await page.waitForSelector('.home-analytics-link');
  for (const width of [390, 1280]) {
    await page.setViewport({ width, height: 900 });
    await page.waitForFunction(() => window.innerWidth === document.documentElement.clientWidth);
    assert.equal(await page.$eval('.home-activity-actions', (element) => {
      const heatmap = element.querySelector('.home-activity-trigger').getBoundingClientRect();
      const analytics = element.querySelector('.home-analytics-link').getBoundingClientRect();
      return analytics.left >= heatmap.right && analytics.top < heatmap.bottom;
    }), true);
  }
  await page.locator('.home-analytics-link').click();
  await page.waitForFunction(() => location.pathname === '/users/1/analytics');
  // A slow membership list shouldn't hide MRs that GitLab already returned.
  await page.waitForSelector('.analytics-chart canvas', { timeout: 5000 });
  await rowCount(7);
  await page.waitForFunction(() => document.querySelector('.analytics-loading')?.textContent.includes('Loading merge requests and projects'));
  holdCommits = true;
  remainingProjects.resolve();
  await page.waitForFunction(() => document.querySelector('.analytics-loading')?.textContent.includes('1 of 2 projects'));
  assert.equal(await page.$eval('.analytics-metric[data-tone=purple] .analytics-metric-value', (element) => element.textContent), '1');
  // Changing the period cancels the previous scan and replaces its rows.
  const cancelled = [];
  page.on('requestfailed', (request) => {
    if (request.url().includes('/projects/78/repository/commits')) cancelled.push(request.failure().errorText);
  });
  await click('Last 7 days');
  await rowCount(5);
  await page.waitForSelector('.analytics-loading', { hidden: true });
  assert.deepEqual(cancelled, ['net::ERR_ABORTED']);
  assert.equal(await page.$eval('.analytics-metric[data-tone=purple] .analytics-metric-value', (element) => element.textContent), '2');
  await page.locator('.analytics-search input').fill('group/second');
  await rowCount(1);
  await page.locator('.analytics-request-link').click();
  await page.waitForFunction(() => location.pathname === '/repository/78/merge-requests/1');
  await page.goBack();
  await page.waitForSelector('.analytics-chart canvas');

  await page.goto(`${base}/users/2?account=analytics`);
  await page.locator('a[href="/users/2/analytics?account=analytics"]').click();
  await page.waitForSelector('.analytics-chart canvas');
  await page.waitForSelector('.analytics-loading', { hidden: true });
  await rowCount(1);
  assert.equal(await page.$eval('.analytics-metric[data-tone=purple] .analytics-metric-value', (element) => element.textContent), '1');
  assert.match(await page.$eval('.analytics-dashboard header', (element) => element.textContent), /Bob/);

  assert.deepEqual(errors, []);
  console.log('Analytics dashboard browser check passed.');
} finally {
  await browser.close();
}
