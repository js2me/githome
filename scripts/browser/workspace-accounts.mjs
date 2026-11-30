import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from './mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const accounts = ['alpha', 'beta'].map((id) => ({
  id,
  provider: 'gitlab',
  gitToken: `token-${id}`,
  gitlabUrl: `https://${id}.gitlab.test`,
}));

const page = await browser.newPage();
page.setDefaultTimeout(8000);
let stage;
try {
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument((items) => {
    localStorage.setItem('githome.language', 'en');
    if (!localStorage.getItem('githome:connections')) {
      localStorage.setItem('githome:connections', JSON.stringify({ items, activeId: items[0].id }));
    }
  }, accounts);

  const reads = [];
  const writes = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const [, , host, , , ...segments] = new URL(request.url()).pathname.split('/');
    const path = '/' + segments.join('/');
    const id = host.split('.')[0];
    const headers = request.headers();
    const token = headers['private-token'];
    const namespace = { id: 100, name: 'team', path: 'team', kind: 'group' };
    const project = {
      id: 77, name: `Project ${id}`, name_with_namespace: `team / ${id}`,
      path_with_namespace: 'team/demo', namespace, default_branch: 'main',
      web_url: `https://${host}/team/demo`,
    };
    const user = { id: 21, name: `User ${id}`, username: id };
    const date = '2026-01-01T10:00:00Z';
    const mr = {
      id: 101, iid: 7, project_id: 77, title: `Review ${id}`,
      description: `Description ${id}`, author: user, reviewers: [], assignees: [],
      state: 'opened', draft: false, detailed_merge_status: 'mergeable', labels: [],
      source_branch: 'feature', target_branch: 'main', created_at: date, updated_at: date,
      web_url: `https://${host}/team/demo/-/merge_requests/7`,
      references: { short: '!7', full: 'team/demo!7' },
      diff_refs: { base_sha: 'base', start_sha: 'start', head_sha: 'head' },
    };
    const issue = {
      id: 101, iid: 7, project_id: 77, title: `Issue ${id}`,
      author: user, state: 'opened', assignees: [], labels: [], user_notes_count: 0,
      created_at: date, updated_at: date, web_url: `https://${host}/team/demo/-/issues/7`,
    };
    if (path.startsWith('/projects/')) reads.push({ id, token, path });
    let body = [];
    if (path === '/user') body = user;
    else if (path === '/projects/77' || path === '/projects/team%2Fdemo') body = project;
    else if (path.endsWith('/repository/readme')) body = { file_name: 'README.md', content: '# Demo' };
    else if (path.endsWith('/merge_requests/7')) body = mr;
    else if (path.endsWith('/issues/7')) body = issue;
    else if (path.endsWith('/approvals')) body = { approved_by: [], approvals_required: 0, approvals_left: 0 };
    else if (path.endsWith('/diffs_batch.json')) body = { diff_files: [] };
    else if (path === '/markdown') body = { html: '' };
    else if (request.method() === 'POST' && /\/(notes|discussions)$/.test(path)) {
      const comment = JSON.parse(request.postData()).body;
      writes.push({ id, token, path, comment });
      body = { id: 'thread-301', notes: [{ id: 301, body: comment, author: user, created_at: date }] };
    }
    await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });

  const reviewPath = '/repository/77/merge-requests/7';
  const issuePath = '/repository/77/issues/7';
  const url = (path, account) => `${base}${path}?account=${account}`;
  const heading = (title) => page.locator(`::-p-aria([name=${JSON.stringify(title)}][role="heading"])`).setTimeout(8000).wait();
  const tab = (title) => `.workbench-tab-target[title$="${title}"]`;
  const clickTab = (title) => page.locator(tab(title)).click();
  const draft = '.mr-overview-content textarea';
  const selectDiscussion = () => page.locator('.mr-overview-segments button::-p-text(Discussion)').click();
  const waitDraft = (selector, value) => page.waitForFunction(
    (selector, value) => document.querySelector(selector)?.value === value, { timeout: 8000 }, selector, value,
  );

  stage = 'open the legacy MR URL';
  await page.goto(`${base}${reviewPath}`);
  await heading('Review alpha');
  assert.equal(page.url(), url(reviewPath, 'alpha'));
  await page.waitForSelector('main header a[href="/repository/77?account=alpha"]');
  await selectDiscussion();
  await page.locator(draft).fill('Draft for alpha');

  stage = 'switch accounts and open the second MR';
  await page.locator('header button[aria-controls="workbench-connections-dialog"]').click();
  await page.locator('dialog[open] button[aria-label="beta.gitlab.test"]').click();
  await page.waitForFunction(() => location.pathname === '/' && new URLSearchParams(location.search).get('account') === 'beta');
  await page.keyboard.press('Escape');
  await page.locator('header .workbench-command').click();
  await page.locator('dialog[open] input').fill('https://beta.gitlab.test/team/demo/-/merge_requests/7');
  await page.keyboard.press('Enter');

  await heading('Review beta');
  await selectDiscussion();
  await waitDraft(draft, '');
  await page.locator(draft).fill('Draft for beta');
  assert.equal(await page.$$('.workbench-item-tab').then((tabs) => tabs.length), 2);

  stage = 'switch MR tabs and use browser history';
  await clickTab('Review alpha');
  await heading('Review alpha');
  await waitDraft(draft, 'Draft for alpha');
  assert.equal(page.url(), url(reviewPath, 'alpha'));
  await page.goBack();
  await heading('Review beta');
  await waitDraft(draft, 'Draft for beta');
  await page.goForward();
  await heading('Review alpha');
  await waitDraft(draft, 'Draft for alpha');

  stage = 'send the original MR draft';
  await page.locator('.mr-overview-content button.glass-primary').click();
  await waitDraft(draft, '');
  assert.deepEqual(writes.map(({ id, token, comment }) => ({ id, token, comment })), [
    { id: 'alpha', token: 'token-alpha', comment: 'Draft for alpha' },
  ]);

  stage = 'return to and reload the issue tab';
  await page.goto(url(issuePath, 'beta'));
  await heading('Issue beta');
  const issueDraft = 'main textarea';
  await page.locator(issueDraft).fill('Issue draft for beta');
  await clickTab('Review alpha');
  await heading('Review alpha');
  await clickTab('#7 · Issue beta');
  await heading('Issue beta');
  await waitDraft(issueDraft, 'Issue draft for beta');
  await page.reload();
  await heading('Issue beta');

  stage = 'restore separate pipeline filters';
  const pipelinesPath = '/repository/77/pipelines';
  const pipelineTab = (account) => page.locator(`.workbench-tab-target[title^="${account}.gitlab.test ·"][title$="Pipelines"]`);
  const status = '.pipeline-toolbar select:first-child';
  await page.goto(url(pipelinesPath, 'alpha'));
  await page.locator(status).wait();
  await page.select(status, 'failed');
  await clickTab('Review beta');
  await heading('Review beta');
  await page.locator('header .workbench-command').click();
  await page.locator('dialog[open] input').fill('https://beta.gitlab.test/team/demo');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/repository/77');
  await page.locator('.workbench-sections ::-p-aria([name="Pipelines"][role="button"])').click();
  await page.locator(status).wait();
  assert.equal(page.url(), url(pipelinesPath, 'beta'));
  assert.equal(await page.$eval(status, (select) => select.value), '');
  await page.select(status, 'running');
  await pipelineTab('alpha').click();
  await page.waitForFunction((selector) => document.querySelector(selector)?.value === 'failed', {}, status);
  await pipelineTab('beta').click();
  await page.waitForFunction((selector) => document.querySelector(selector)?.value === 'running', {}, status);

  assert.ok(await page.$(tab('Review alpha')));
  assert.ok(await page.$(tab('Review beta')));
  assert.ok(reads.some(({ id, path }) => id === 'alpha' && path.endsWith('/merge_requests/7')));
  assert.ok(reads.some(({ id, path }) => id === 'beta' && path.endsWith('/merge_requests/7')));
  assert.deepEqual(reads.filter(({ id, token }) => token !== `token-${id}`), []);
  assert.deepEqual(errors, []);

  console.log('Cross-account workspace passed for identical GitLab project and MR IDs, drafts, pipeline filters, history, reload and writes.');
} catch (error) {
  const content = await page.$eval('body', (body) => body.innerText.trim().slice(0, 1000));
  throw new Error(`Failed to ${stage} at ${page.url()}\n${content}`, { cause: error });
} finally {
  await browser.close();
}
