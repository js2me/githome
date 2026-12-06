import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from './browser/mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:connections', JSON.stringify({
      activeId: 'issues-test',
      items: [{ id: 'issues-test', provider: 'gitlab', gitlabUrl: 'https://gitlab.example', gitToken: 'issues-token' }],
    }));
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  const project = { id: 77, name: 'Demo', path_with_namespace: 'team/demo', web_url: 'https://gitlab.example/team/demo', default_branch: 'main' };
  const user = { id: 9, name: 'Issue Author', username: 'author' };
  const makeIssue = (iid, title, fields = {}) => ({
    id: 100 + iid, iid, title, project_id: 77, description: '**Issue description**',
    state: 'opened', author: user, assignees: [], labels: [], confidential: false,
    milestone: null, due_date: null, user_notes_count: 0, subscribed: false,
    created_at: '2026-11-24T12:00:00Z', updated_at: '2026-11-24T12:00:00Z',
    web_url: `https://gitlab.example/team/demo/-/issues/${iid}`, ...fields,
  });
  const issues = new Map([[1, makeIssue(1, 'First issue')], [2, makeIssue(2, 'Second issue')]]);
  const comments = [];
  const writes = [];
  let pageOneSeen = false;
  let pageTwoSeen = false;

  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/git-proxy\/gitlab\.example\/api\/v4/, '');
    const method = request.method();
    const body = request.postData() ? JSON.parse(request.postData()) : undefined;
    let result;
    const headers = {};
    if (path === '/user') result = user;
    else if (path === '/markdown') result = { html: body.text.includes('**Issue description**') ? '<p><strong>Issue description</strong></p>' : `<p>${body.text}</p>` };
    else if (path === '/projects/77' || path === '/projects/team%2Fdemo') result = project;
    else if (path === '/projects/77/labels') result = [{ id: 13, name: 'Ready', color: '#008800' }];
    else if (path === '/projects/77/members/all') result = [user];
    else if (path === '/projects/77/milestones') result = [{ id: 14, title: 'Milestone' }];
    else if (path === '/projects/77/issues' && method === 'GET') {
      const state = url.searchParams.get('state');
      const term = url.searchParams.get('search');
      let all = [...issues.values()].filter((issue) => (state === 'all' || issue.state === state) && (!term || issue.title.includes(term)));
      if (!term && all.length === 2) {
        const number = Number(url.searchParams.get('page'));
                if (number === 1) {
          pageOneSeen = true;
          headers['X-Next-Page'] = '2';
          all = [all[0], ...Array.from({ length: 17 }, (_, index) => makeIssue(100 + index, `Scrolling sample ${index + 1}`))];
        } else if (number === 2) {
          pageTwoSeen = true;
          all = [all[1]];
        } else all = [];
      }
      result = all;
    } else if (path === '/projects/77/issues' && method === 'POST') {
      writes.push({ method, path, body });
      result = makeIssue(3, body.title, { description: body.description });
      issues.set(3, result);
    } else if (/^\/projects\/77\/issues\/\d+$/.test(path)) {
      const iid = Number(path.split('/').at(-1));
      const issue = issues.get(iid);
      if (method === 'PUT') {
        writes.push({ method, path, body });
        if (body.state_event) issue.state = body.state_event === 'close' ? 'closed' : 'opened';
        if (body.title) issue.title = body.title;
        if (body.labels) issue.labels = body.labels.split(',');
        if (body.assignee_ids) issue.assignees = body.assignee_ids.map(() => user);
        if (body.milestone_id) issue.milestone = { id: body.milestone_id, title: 'Milestone' };
      }
      result = issue;
    } else if (path === '/projects/77/issues/1/discussions' && method === 'GET') result = comments;
    else if (path === '/projects/77/issues/1/notes' && method === 'POST') {
      writes.push({ method, path, body });
      result = { id: 901, author: user, body: body.body, created_at: '2026-11-25T12:00:00Z' };
      comments.push({ id: 'comment-1', individual_note: true, notes: [result] });
    } else if (path === '/projects/77/issues/1/notes/901' && method === 'PUT') {
      writes.push({ method, path, body });
      result = comments[0].notes[0];
      result.body = body.body;
    } else if (path === '/projects/77/issues/1/notes/901' && method === 'DELETE') {
      writes.push({ method, path, body });
      comments.length = 0;
      await request.respond({ status: 204 });
      return;
    } else if (/\/(issues\/\d+\/(discussions|links|award_emoji|related_merge_requests|closed_by)|pipelines)$/.test(path)) result = [];
    else if (path.includes('/repository/')) {
      await request.respond({ status: 404 });
      return;
    } else result = [];
    await request.respond({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(result ?? null) });
  });

  const button = (name) => page.locator(`::-p-aria([name=${JSON.stringify(name)}][role="button"])`);
  const field = (name) => page.locator(`::-p-aria([name=${JSON.stringify(name)}])`);
  const heading = (name) => page.waitForSelector(`::-p-aria([name=${JSON.stringify(name)}][role="heading"])`);
  const issueLink = (iid) => page.locator(`a[href="/repository/77/issues/${iid}?account=issues-test"]`);
  const tabs = () => page.$$eval('.workbench-item-tab .workbench-tab-target', (nodes) => nodes.map((node) => ({ text: node.textContent.trim(), active: node.hasAttribute('aria-current') })));
  const waitTab = (title, active = true) => page.waitForFunction((title, active) =>
    [...document.querySelectorAll('.workbench-item-tab .workbench-tab-target')].some((node) => node.textContent.trim() === title && node.hasAttribute('aria-current') === active), {}, title, active);

  await page.goto(`${base}/repository/77`);
  await button('Issues').click();
  await page.waitForSelector('section[aria-label="Issues"]');
  await issueLink(1).wait();
  assert.equal(pageTwoSeen, false);
  assert.equal(await button('Next').waitHandle({ signal: AbortSignal.timeout(100) }).catch(() => null), null);
  const scroll = '[data-lane="open"] .issue-board-cards';
  await page.$eval(scroll, (node) => { node.scrollTop = node.scrollHeight; });
  await issueLink(2).wait();
  assert.equal(await page.$eval(scroll, (node) => node.querySelectorAll('.issue-board-card').length), 19);
  assert(await page.$('a[href="/repository/77/issues/1?account=issues-test"]'));
  await issueLink(2).click();
  await heading('Second issue');
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async (text) => { window.copiedText = text; },
    });
  });
  await button('Copy link').click();
  await page.waitForFunction(
    () => window.copiedText === 'https://gitlab.example/team/demo/-/issues/2',
    { timeout: 3000 },
  );
  await waitTab('#2 · Second issue');
  assert(pageOneSeen && pageTwoSeen);
  await button('Issues').click();
  await issueLink(1).click();
  await heading('First issue');
  await page.waitForSelector('article strong');
  await waitTab('#1 · First issue');
  await waitTab('#2 · Second issue', false);

  await button('Edit').click();
  await field('Title').fill('Edited issue');
  await page.waitForFunction(() => [...document.querySelectorAll('select[multiple]')].every((select) => !select.disabled && select.options.length));
  const multiple = await page.$$('select[multiple]');
  await multiple[0].select('9');
  await multiple[1].select('Ready');
  await page.select('select:has(option[value="14"])', '14');
  await button('Save').click();
  await heading('Edited issue');
  await waitTab('#1 · Edited issue');
  await field('Comment').filter((element) => element.tagName === 'TEXTAREA').fill('A new comment');
  await button('Comment').click();
  await page.waitForFunction(() => document.querySelector('#note_901')?.textContent.includes('A new comment'));

  await button('Edit comment').click();
  await field('Edit comment').filter((element) => element.tagName === 'TEXTAREA').fill('Edited comment');
  await button('Save').click();
  await page.waitForFunction(() => document.querySelector('#note_901')?.textContent.includes('Edited comment'));
  page.once('dialog', (dialog) => void dialog.accept());
  await button('Delete comment').click();
  await page.waitForFunction(() => !document.querySelector('#note_901'));

  await button('Close issue').click();
  await button('Reopen issue').wait();
  assert.deepEqual(writes.map(({ body }) => body), [
    { title: 'Edited issue', assignee_ids: [9], labels: 'Ready', milestone_id: 14 },
    { body: 'A new comment' },
    { body: 'Edited comment' },
    undefined,
    { state_event: 'close' },
  ]);
  await page.locator('.workbench-tab-close[aria-label*="Edited issue"]').click();
  await heading('Second issue');
  assert.deepEqual(await tabs(), [{ text: '#2 · Second issue', active: true }]);

  await page.goto(`${base}/repository/77/issues/1`);
  await heading('Edited issue');
  await waitTab('#1 · Edited issue');
  await page.goto(`${base}/repository/77/issues`);
  await page.waitForSelector('section[aria-label="Issues"]');
  await button('New issue').click();
  await field('Title').fill('Created issue');
  await field('Description').filter((element) => element.tagName === 'TEXTAREA').fill('Created from GitHome');
  await button('New issue').click();
  await heading('Created issue');
  await waitTab('#3 · Created issue');
  assert.deepEqual(writes.at(-1)?.body, { title: 'Created issue', description: 'Created from GitHome' });
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await page.locator('dialog input[role="combobox"]').fill('team/demo#2');
  await page.keyboard.press('Enter');
  await heading('Second issue');
  await waitTab('#2 · Second issue');
  assert.equal((await tabs()).filter(({ text }) => text === '#2 · Second issue').length, 1);
  assert.deepEqual(errors, []);
  console.log('GitLab issue navigation, pagination, creation, metadata, comments and lifecycle passed.');
} finally {
  await browser.close();
}
