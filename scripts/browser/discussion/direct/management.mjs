import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, iid, mrApiPath, projectId } from '../fixture.mjs';
import { createVersionsFixture, heads } from '../versions/fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const fixture = createVersionsFixture();
const errors = [];
const reads = [];
const writes = [];
const downloads = [];
const web = '/team/session/-/merge_requests/' + iid;
const diff = 'diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-old\n+new\n';
const patch = 'From ' + heads.current + ' Mon Sep 17 00:00:00 2001\nSubject: [PATCH] update\n\n' + diff;
let pending = 40;
let fail = false;
const author = { id: 'gid://gitlab/User/21' };
const trigger = 'header summary::-p-text(Действия)';
const dialog = '.mr-management[open]';
const submit = dialog + ' button[type=submit]';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-menu-' + name + '.webp' });
};
const visit = async (query = '') => {
  const count = reads.length;
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid + query);
  await visible('.mr-review-actions[aria-busy=false] button');
  assert.equal(reads.length, count);
};
const todo = async (label) => {
  await click(trigger);
  await click('header details[open] ::-p-aria([name="' + label + '"][role="button"])');
  await visible(submit);
};
const close = async () => {
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true });
};
const download = async (format, url, name) => {
  const count = downloads.length;
  await click(trigger);
  const target = 'header details[open] [data-patch-format=' + format + ']';
  await visible(target);
  await page.$eval(target, (node) => node.scrollIntoView({ block: 'center' }));
  if (downloads.length === 0) await screen('downloads');
  await click(target);
  if (fail) {
    await visible('[data-patch-fallback]');
    assert.equal(await page.$eval('[data-patch-fallback]', (node) => node.href), 'https://' + host + url);
    assert.deepEqual(await page.evaluate(() => window.savedExports), []);
    await screen('fallback');
  } else {
    await page.waitForFunction(() => window.savedExports.length);
    assert.deepEqual(await page.evaluate(() => window.savedExports.splice(0)), [
      { name, text: format === 'diff' ? diff : patch },
    ]);
  }
  assert.equal(downloads.length, count + 1);
  assert.deepEqual(downloads.at(-1), [url, true]);
};

try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.stack));
  await page.setViewport({ width: 1320, height: 880 });
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'patch-' + crypto.randomUUID(),
      provider: 'gitlab',
      gitlabUrl: 'https://' + host,
      gitToken: 'private-fixture',
    };
    localStorage.setItem('githome.language', 'ru');
    localStorage.setItem('githome:connections', JSON.stringify({ activeId: account.id, items: [account] }));
    const click = HTMLAnchorElement.prototype.click;
    window.savedExports = [];
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download || !this.href.startsWith('blob:')) return click.call(this);
      const name = this.download;
      void fetch(this.href)
        .then((r) => r.text())
        .then((text) => window.savedExports.push({ name, text }));
    };
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.replace('/git-proxy/' + host, '');
    const json = (value) =>
      request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(value) });
    if (path === '/api/graphql') {
      const { query, variables } = JSON.parse(request.postData());
      if (query.includes('query MyMergeRequestTodo')) {
        reads.push(variables);
        const manual = { author, state: 'pending', action: 'marked', note: null };
        const nodes = [
          { ...manual, id: 'gid://gitlab/Todo/91', action: 'mentioned' },
          { ...manual, id: 'gid://gitlab/Todo/92', note: { id: 'gid://gitlab/Note/44' } },
          { ...manual, id: 'gid://gitlab/Todo/93', author: { id: 'gid://gitlab/User/30' } },
        ];
        if (pending) nodes.push({ ...manual, id: 'gid://gitlab/Todo/' + pending });
        return json({
          data: {
            currentUser: author,
            project: {
              id: 'gid://gitlab/Project/' + projectId,
              mergeRequest: {
                id: 'gid://gitlab/MergeRequest/101',
                iid: String(iid),
                currentUserTodos: { nodes, pageInfo: { hasNextPage: false, endCursor: null } },
              },
            },
          },
        });
      }
    }
    if (
      path === mrApiPath + '/raw_diffs' ||
      path.startsWith(web + '.') ||
      path.startsWith(web + '/diffs.')
    ) {
      downloads.push([path + url.search, request.headers()['private-token'] === 'private-fixture']);
      return request.respond({
        status: 200,
        contentType: fail ? 'text/html' : 'text/plain',
        body: fail ? '<form>Sign in</form>' : path.endsWith('.patch') ? patch : diff,
      });
    }
    if (path.startsWith('/api/v4/todos/') || path === mrApiPath + '/todo') {
      writes.push([request.method(), path]);
      if (path === mrApiPath + '/todo') return json({ id: (pending = 43), state: 'pending' });
      const id = pending;
      pending = undefined;
      return json({ id, state: 'done' });
    }
    return fixture.handle(request);
  });
  await visit();
  const done = 'Отметить дело выполненным';
  await todo(done);
  assert.deepEqual(reads, [{ path: 'team/session', iid: String(iid), after: null }]);
  await screen('todo');
  await close();
  assert.deepEqual(writes, []);
  await todo(done);
  pending = 42;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.deepEqual(writes, []);
  await close();
  await todo(done);
  await click(submit);
  await visible(dialog + ' [role=status]');
  assert.deepEqual(writes, [['POST', '/api/v4/todos/42/mark_as_done']]);
  await close();
  await todo('Добавить в список дел');
  await click(submit);
  await visible(dialog + ' [role=status]');
  assert.deepEqual(writes.at(-1), ['POST', mrApiPath + '/todo']);
  await close();
  console.log('✓ Only the confirmed pending personal MR reminder can be completed and re-added');

  await download('diff', mrApiPath + '/raw_diffs', 'mr-7.diff');
  await download('patch', web + '.patch', 'mr-7.patch');
  await visit('?version=40');
  await visible('[data-open-latest-version]');
  await download('diff', web + '/diffs.diff?diff_id=40', 'mr-7-v40.diff');
  await visit('?fromVersion=40&version=41');
  await visible('[data-exit-comparison]');
  const compare = web + '/diffs.patch?diff_id=41&start_sha=' + heads.older;
  await download('patch', compare, 'mr-7-from-bbbbbbbb-v41.patch');
  fail = true;
  await page.setViewport({ width: 320, height: 740 });
  await download('patch', compare);
  assert.deepEqual(errors, []);
  console.log(
    '✓ Current, historical and comparison downloads use GitLab paths and keep credentials out of URLs',
  );
} catch (error) {
  console.error(page.url(), reads, writes, downloads, errors);
  console.error(await page.evaluate(() => document.body.innerText.slice(0, 1000)).catch(() => {}));
  await screen('failed').catch(() => {});
  throw error;
} finally {
  await browser.close();
}
