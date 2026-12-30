import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';
import { createFixture, currentHead, filePath, host, iid, mrApiPath, projectId } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const root = mrApiPath + '/draft_notes';
const fixture = createFixture();
const drafts = new Map();
let id = 0;
let failed = true;
let active = true;
let partial = false;
let refreshFailure = false;
const sent = [];
const errors = [];
const publishing = Promise.withResolvers();
const writes = [];
const send = (req, data, status = 200) =>
  req.respond({
    status,
    contentType: 'application/json',
    body: data == null ? '' : JSON.stringify(data),
  });
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/' + name + '.webp' });
};
const click = (selector) => page.locator(selector).click();
const type = (selector, text) => page.locator(selector).fill(text);
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const fits = async (selector) =>
  assert.ok(
    await page.$eval(
      selector,
      (node) =>
        node.scrollWidth <= node.clientWidth &&
        node.getBoundingClientRect().right <= innerWidth &&
        node.getBoundingClientRect().left >= 0,
    ),
    selector,
  );
const dialog = 'dialog.draft-review[open]';
const confirm = 'dialog.draft-confirm[open]';
const accept = () => click(confirm + ' footer button:last-child');
const summary = dialog + ' [data-draft-summary]';
const review = '[data-draft-review]';
const count = (n) =>
  page.waitForFunction(
    (selector, n) => document.querySelector(selector)?.textContent.trim().endsWith(String(n)),
    {},
    review,
    n,
  );
const blocksReload = () =>
  page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
const general = '.mr-overview-content .glass-panel:has(textarea[placeholder^="Write a general"])';
const open = () => page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid);
try {
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.setViewport({ width: 1340, height: 840 });
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'review',
      provider: 'gitlab',
      gitlabUrl: 'https://' + host,
      gitToken: 'fixture',
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ activeId: account.id, items: [account] }),
    );
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', async (request) => {
    const path = new URL(request.url()).pathname.replace('/git-proxy/' + host, '');
    const method = request.method();
    if (path === '/api/v4/version') return send(request, { version: '19.7.0-ee' });
    if (!path.startsWith(root)) {
      if (path.startsWith(mrApiPath + '/discussions') && method !== 'GET')
        errors.push(method + ' ' + path);
      return fixture.handle(request);
    }
    if (!active) return send(request, {}, 404);
    if (method === 'GET') {
      if (refreshFailure) {
        refreshFailure = false;
        return send(request, {}, 503);
      }
      return send(request, [...drafts.values()]);
    }
    const body = JSON.parse(request.postData() || '{}');
    writes.push([method, path, body]);
    if (method === 'POST' && path === root) {
      if (failed) {
        failed = false;
        return send(request, {}, 503);
      }
      const note = {
        id: ++id,
        author_id: 21,
        merge_request_id: 101,
        note: body.note,
        position: body.position,
        discussion_id: body.in_reply_to_discussion_id,
      };
      drafts.set(id, note);
      return send(request, note, 201);
    }
    if (method === 'POST' && path === root + '/bulk_publish') {
      await publishing.promise;
      for (const key of partial ? body.ids.slice(0, 1) : body.ids) {
        sent.push(drafts.get(key).note);
        drafts.delete(key);
      }
      return send(request, null, 204);
    }
    const key = Number(path.slice(root.length + 1).split('/')[0]);
    if (!drafts.has(key)) return send(request, {}, 404);
    if (method === 'PUT' && !path.endsWith('/publish')) {
      Object.assign(drafts.get(key), body);
      return send(request, drafts.get(key));
    }
    if (method === 'PUT') {
      sent.push(drafts.get(key).note);
      if (partial) refreshFailure = true;
    }
    drafts.delete(key);
    return send(request, null, 204);
  });
  await open();
  const card = '.git-diff > article:first-child';
  await click(card + ' header button::-p-text(File comment)');
  const file = '[data-review-draft=file]';
  const fileBody = 'Check the sign-out branch before merging.';
  await type(file + ' textarea', fileBody);
  await click(file + ' [data-add-to-review]');
  await visible(file + ' [role=alert]');
  assert.equal(await page.$eval(file + ' textarea', (input) => input.value), fileBody);
  await click(file + ' [data-add-to-review]');
  await gone(file);
  await count(1);
  assert.equal(drafts.get(1).position.position_type, 'file');
  assert.equal(drafts.get(1).position.new_path, filePath);

  const row = await page.waitForFunction(() =>
    [...document.querySelectorAll('[data-diff-review-unit]')].find((el) =>
      el.textContent.includes('clearSessionOnSignOut'),
    ),
  );
  const button = await row.asElement().$('.git-diff-comment-button:not(.git-diff-ai-button)');
  await button.evaluate((el) => el.click());
  const line = '[data-review-draft=line]';
  await type(line + ' textarea', 'Keep this event idempotent.');
  await click(line + ' [data-add-to-review]');
  await gone(line);
  await count(2);
  assert.equal(drafts.get(2).position.position_type, 'text');
  assert.equal(drafts.get(2).position.new_line, 202);
  assert.equal(drafts.get(2).position.head_sha, currentHead);

  const discussion = '.mr-overview-segments button::-p-text(Discussion)';
  await click(discussion);
  const reply = '.mr-overview-content [data-mr-discussion-id="91"] .mr-discussion-reply-form';
  await type(reply + ' textarea', 'Follow-up in the test suite.');
  await click(reply + ' [data-add-to-review]');
  await count(3);
  assert.equal(drafts.get(3).discussion_id, '91');
  assert.equal(await page.$eval(reply + ' textarea', (input) => input.value), '');
  await type(general + ' textarea', 'Also check the release notes.');
  await click(general + ' [data-add-to-review]');
  await count(4);
  assert.equal(drafts.get(4).position, undefined);
  assert.equal(await page.$eval(general + ' textarea', (input) => input.value), '');
  assert.deepEqual(sent, []);
  await page.reload();
  await count(4);
  await click(review);
  const item = (n) => dialog + ' [data-draft-id="' + n + '"]';
  await visible(item(4));
  assert.match(await page.$eval(dialog, (node) => node.innerText), /session-state.ts:202/);
  await screen('drafts');
  await click(item(1) + ' [data-draft-edit]');
  await type(dialog + ' [data-draft-text]', 'Review the sign-out branch.');
  assert.ok(await blocksReload());
  await page.keyboard.press('Escape');
  await visible(confirm);
  await page.keyboard.press('Escape');
  await gone(confirm);
  assert.equal(
    await page.$eval(dialog + ' [data-draft-text]', (input) => input.value),
    'Review the sign-out branch.',
  );
  // A stale save must keep the local editor open and offer a comparison.
  drafts.get(1).note = 'Changed in another tab.';
  const writeCount = writes.length;
  await click('[data-draft-save]');
  await visible(dialog + ' [role=alert]');
  await click('[data-draft-refresh]');
  await visible('[data-draft-conflict]');
  assert.equal(writes.length, writeCount);
  assert.equal(await page.$('[data-draft-save]:enabled'), null);
  assert.match(await page.$eval('[data-draft-conflict]', (el) => el.innerText), /another tab/);
  await click('[data-draft-use-server]');
  await visible(confirm);
  await page.keyboard.press('Escape');
  await gone(confirm);
  await click('[data-draft-keep-mine]');
  await gone('[data-draft-conflict]');
  assert.equal(
    await page.$eval('[data-draft-text]', (el) => el.value),
    'Review the sign-out branch.',
  );
  await click('[data-draft-save]');
  await gone('[data-draft-text]');
  assert.equal(drafts.get(1).note, 'Review the sign-out branch.');
  assert.equal(drafts.get(1).position.position_type, 'file');
  assert.ok(!(await blocksReload()));
  await click(item(3) + ' [data-draft-delete]');
  await visible(confirm);
  await page.keyboard.press('Escape');
  await gone(confirm);
  assert.equal(drafts.size, 4);
  await click(item(3) + ' [data-draft-delete]');
  await accept();
  await gone(item(3));
  assert.ok(!drafts.has(3));
  await click(item(2) + ' [data-draft-publish]');
  await accept();
  await gone(item(2));
  assert.deepEqual(sent, ['Keep this event idempotent.']);
  await page.setViewport({ width: 320, height: 640 });
  await fits(dialog);
  await fits(dialog + ' .gh-dialog-body');
  await type(summary, 'Thanks for the changes.');
  await screen('drafts-small');
  await click('[data-draft-publish-all]');
  await visible(confirm);
  await fits(confirm);
  const before = writes.length;
  drafts.get(4).note = 'Another edit from the web.';
  await accept();
  await visible(dialog + ' [role=alert]');
  assert.equal(writes.length, before);
  assert.ok(await page.$eval('[data-draft-publish-all]', (el) => el.disabled));
  await click('[data-draft-refresh]');
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.textContent.includes('Another edit'),
    {},
    item(4),
  );
  assert.equal(await page.$eval(summary, (input) => input.value), 'Thanks for the changes.');
  await click('[data-draft-publish-all]');
  const publishingRequest = page.waitForRequest((request) =>
    request.url().endsWith('draft_notes/bulk_publish'),
  );
  await accept();
  const request = await publishingRequest;
  assert.ok(await blocksReload());
  await page.keyboard.press('Escape');
  assert.ok(await page.$(dialog + ' [data-draft-close]:disabled'));
  assert.deepEqual(JSON.parse(request.postData()), {
    ids: [1, 4],
    note: 'Thanks for the changes.',
  });
  publishing.resolve();
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.innerText.includes('Published in GitLab.'),
    {},
    dialog,
  );
  assert.ok(!(await blocksReload()));
  assert.deepEqual(sent, [
    'Keep this event idempotent.',
    'Review the sign-out branch.',
    'Another edit from the web.',
  ]);
  assert.ok(!drafts.size);
  await click('[data-draft-close]');
  await gone(dialog);
  await gone(review);

  // Review command names without reformatting code examples or displaying
  // arguments in the warning. A 204 need not mean that every note was sent.
  partial = true;
  await page.setViewport({ width: 1280, height: 850 });
  await click(discussion);
  const code = '    /approve\n    /close  ';
  for (const text of [code, 'Please take a look.\n/assign @private']) {
    await type(general + ' textarea', text);
    await click(general + ' [data-add-to-review]');
    await count(text === code ? 1 : 2);
  }
  assert.equal(drafts.get(5).note, code);
  await click(review);
  await visible(item(6));
  await type(summary, '/label ~documentation');
  await click('[data-draft-publish-all]');
  await visible('[data-draft-commands]');
  assert.equal(
    await page.$eval('[data-draft-commands] code', (el) => el.textContent),
    '/assign · /label',
  );
  await accept();
  await visible('[data-draft-warning]');
  assert.equal(await page.$eval(summary, (el) => el.value), '');
  assert.equal(sent.at(-1), code);
  assert.ok(!drafts.has(5) && drafts.has(6));
  const afterPartial = writes.length;
  await click('[data-draft-publish-all]');
  await accept();
  await visible(dialog + ' footer [role=alert]');
  assert.ok(await page.$eval('[data-draft-publish-all]', (el) => el.disabled));
  await click('[data-draft-refresh]');
  await gone(item(6));
  assert.equal(writes.length, afterPartial + 1);
  assert.equal(writes.at(-1)[1], root + '/6/publish');
  assert.ok(!drafts.size);
  await click('[data-draft-close]');
  await gone(dialog);
  active = false;
  await page.setViewport({ width: 1280, height: 850 });
  await page.reload();
  await click(discussion);
  await visible(general + ' textarea');
  assert.equal(await page.$('[data-add-to-review]'), null);
  assert.ok(await page.$(general + ' button[aria-keyshortcuts]'));
  assert.deepEqual(errors, []);
  console.log(
    'GitLab private review drafts, replies, recovery, concurrent edits, commands, partial publication, unsupported server and mobile checks passed',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open], [data-review-draft], [role=alert]')].map(
        (node) => node.innerText.slice(-240),
      ),
    ),
  );
  await screen('drafts-failed');
  throw error;
} finally {
  publishing.resolve();
  await browser.close();
}
