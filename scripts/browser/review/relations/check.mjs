import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { createFixture, host, iid, mrApiPath, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const fixture = createFixture();
const account = 'relations';
const errors = [];
const requests = [];
const people = ['Erica Gomez', 'Sam Jones', 'Stella Rogers', 'James Lee', 'Lin Chen', 'Jules King'].map(
  (name, i) => ({ name, username: name.split(' ')[0].toLowerCase(), id: i + 801 }),
);
const issue = {
  id: 91,
  iid: 11,
  project_id: projectId,
  title: 'Prevent concurrent sign-in loops',
  state: 'opened',
  author: people[0],
  assignees: [],
  labels: [],
  confidential: true,
  created_at: '2026-12-13',
  updated_at: '2026-12-13',
  issue_type: 'issue',
  time_stats: { time_estimate: 0, total_time_spent: 0 },
  web_url: 'https://' + host + '/team/session/-/issues/11',
  user_notes_count: 0,
};
const other = {
  ...issue,
  id: 101,
  project_id: 88,
  title: 'Keep existing settings',
  state: 'closed',
  confidential: false,
  references: { full: 'team/portal#11' },
  web_url: 'https://untrusted.test/example?secret=1',
};
const external = { id: 'APP-43', title: 'Rotate API tokens' };
let closingError = 0;
let relatedError = 0;
let hold;
const toggle = (kind) => '[data-related-toggle=' + kind + ']';
const refresh = '[data-related-refresh]';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
const count = (selector, expected) =>
  page.waitForFunction(
    (selector, expected) => document.querySelectorAll(selector).length === expected,
    {},
    selector,
    expected,
  );
const screen = async (name) => {
  await page.$eval('.mr-related', (el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const out = await page.$$eval('.mr-related,.mr-related li,.mr-related button', (nodes) =>
    nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.innerText),
  );
  assert.deepEqual(out, []);
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-relations-' + name + '.webp' });
};
const href = (id) => page.$eval('[data-related-issue="' + id + '"] a', (el) => el.href);
let step = 'load only on demand';
try {
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/src/')) errors.push(response.url());
  });
  await page.setViewport({ width: 1380, height: 865 });
  await page.evaluateOnNewDocument(
    (host, lang, id) => {
      const account = {
        id,
        provider: 'gitlab',
        gitlabUrl: 'https://' + host,
        gitToken: 'fixture',
        jiraUrl: 'https://tracker.test/jira',
      };
      localStorage.setItem('githome.language', lang);
      localStorage.setItem('githome:connections', JSON.stringify({ activeId: id, items: [account] }));
    },
    host,
    lang,
    account,
  );
  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace('/git-proxy/' + host, '');
    const json = (body, status = 200, headers = {}) =>
      request.respond({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/api/v4/projects/' + projectId + '/issues/' + issue.iid) return json(issue);
    if (
      !['related_issues', 'closes_issues', 'participants'].some(
        (resource) => path === mrApiPath + '/' + resource,
      )
    )
      return fixture.handle(request);
    requests.push([request.method(), path.split('/').at(-1)]);
    if (path.endsWith('/participants')) {
      if (hold) await hold.promise;
      return json(people);
    }
    if (path.endsWith('/closes_issues'))
      return closingError ? json({}, closingError) : json([issue, external]);
    if (relatedError) return json({}, relatedError);
    return url.searchParams.get('page') === '1'
      ? json([issue, other], 200, { 'X-Next-Page': '2' })
      : json([{ id: 'opaque', title: 'Unlinked external issue', web_url: 'javascript:alert(1)' }]);
  });
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid + '?account=' + account, {
    waitUntil: 'domcontentloaded',
  });
  await visible(toggle('issues'));
  assert.deepEqual(requests, []);
  step = 'project and external issue links';
  await click(toggle('issues'));
  await count('[data-related-issue]', 4);
  await count('[data-related-closing]', 2);
  assert.equal(await href(91), base + '/repository/77/issues/11?account=relations');
  assert.equal(await href(101), base + '/repository/88/issues/11?account=relations');
  assert.equal(await href('APP-43'), 'https://tracker.test/jira/browse/APP-43');
  assert.equal(await page.$('[data-related-issue=opaque] a'), null);
  assert.ok(
    (await page.$eval('[data-related-issue="101"]', (el) => el.innerText)).includes('team/portal#11'),
  );
  assert.equal(requests.length, 3);
  await screen('issues');
  step = 'people and local search';
  await click(toggle('people'));
  await count('[data-related-person]', 6);
  assert.equal(
    await page.$eval('[data-related-person="801"] button', (el) => el.dataset.workspaceHref),
    '/users/801?account=relations',
  );
  await screen('people');
  await page.setViewport({ width: 320, height: 720 });
  await page.waitForFunction(
    () => document.querySelector('#mr-files-pane')?.getBoundingClientRect().right <= 1,
  );
  await page.type('[data-related-search]', '@sam');
  await count('[data-related-person]', 1);
  await visible('[data-related-person="802"]');
  assert.equal(requests.length, 4);
  await screen('mobile-people');
  step = 'late people response and independent endpoint errors';
  hold = Promise.withResolvers();
  await click(refresh);
  await visible(refresh + ':disabled');
  closingError = 429;
  await click(toggle('issues'));
  await visible('[data-related-missing=closing]');
  await count('[data-related-issue]', 3);
  await count('[data-related-closing]', 0);
  hold.resolve();
  await pause(100);
  await count('[data-related-person]', 0);
  await screen('mobile-partial');
  closingError = 403;
  relatedError = 403;
  await click(refresh);
  await visible('.mr-related [role=alert]');
  await count('[data-related-issue]', 0);
  closingError = 0;
  relatedError = 0;
  await click(refresh);
  await count('[data-related-issue]', 4);
  await hidden('.mr-related [role=alert]');
  await screen('mobile-issues');
  step = 'open in workspace';
  await click('[data-related-issue="91"] a');
  await page.waitForFunction(
    (title) =>
      location.pathname === '/repository/77/issues/11' &&
      new URL(location.href).searchParams.get('account') === 'relations' &&
      document.querySelector('header.issue-card h1')?.innerText.includes(title),
    {},
    issue.title,
  );
  assert.ok(requests.every(([method]) => method === 'GET'));
  assert.deepEqual(fixture.writes, []);
  assert.deepEqual(errors, []);
  console.log('MR issues and participants passed', lang);
} catch (error) {
  console.error(
    step,
    page.url(),
    await page.evaluate(() => document.body.innerText.slice(0, 1750)),
    requests,
    errors,
  );
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-relations-failure.webp' });
  throw error;
} finally {
  hold?.resolve();
  await browser.close();
}
