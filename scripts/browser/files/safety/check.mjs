import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { host, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import {
  binary,
  createSafetyFixture,
  feature,
  file,
  path,
  projectUrl,
  revision,
  text,
} from './fixture.mjs';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const base = process.env.BASE ?? 'http://localhost:1420';
const page = await browser.newPage();
const server = createSafetyFixture();
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/files-safety-' + name + '.webp',
    });
};
const open = (name) =>
  page.goto(
    base +
      '/repository/' +
      projectId +
      '/files?' +
      new URLSearchParams({ branch: 'main', file: name }),
  );
const copied = (value) => page.waitForFunction((expected) => window.copied === expected, {}, value);
const dialog = 'dialog.repository-remote[open]';
const manage = '.repository-manage-branches';
const alert = dialog + ' [role=alert]';
const confirm = dialog + ' input[name=confirm]:enabled';
const submit = dialog + ' button[type=submit]:enabled';
const dismiss = async () => {
  await page.keyboard.press('Escape');
  await gone(dialog);
};
const action = async (name, operation) => {
  await click(manage);
  await click(dialog + ' button[aria-label="Actions · ' + name + '"]');
  await click(dialog + ' .repository-branch-actions button:enabled::-p-text(' + operation + ')');
};
const cleanup = async () => {
  await click(manage);
  await click(dialog + ' .repository-branches-foot .gh-btn-danger:enabled');
  await visible(confirm);
};
const line = (n) => '[data-source-select-line="' + n + '"]';
const selected = () =>
  page.$$eval('[data-source-linked-line]', (items) =>
    items.map((el) => Number(el.dataset.sourceLine)),
  );
const shiftClick = async (n) => {
  await page.keyboard.down('Shift');
  await click(line(n));
  await page.keyboard.up('Shift');
};
const menu = 'button[aria-label="File actions"]';
const permanent = projectUrl + '/-/blob/' + revision + '/' + file;
const desktop = { width: 1280, height: 800 };
const mobile = { width: 320, height: 680 };
let stage = 'setup';
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => server.errors.push(error.message));
  await page.setViewport(desktop);
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'files',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://' + host,
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ activeId: account.id, items: [account] }),
    );
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', server.handle);
  await open(file);
  stage = 'select lines, copy the exact displayed commit and retain focus';
  await click(line(4));
  await shiftClick(2);
  assert.deepEqual(await selected(), [2, 3, 4]);
  assert.ok(await page.$eval(line(2), (node) => node === document.activeElement));
  await click('.repository-file-header button[aria-label="Copy link to lines 2–4"]');
  await copied(permanent + '#L2-4');
  await shiftClick(5);
  assert.deepEqual(await selected(), [4, 5]);
  await page.keyboard.press('y');
  await copied(permanent + '#L4-5');
  await screen('selection');
  await page.keyboard.press('Escape');
  assert.deepEqual(await selected(), []);
  await click(menu);
  await click('.repository-file-menu button[aria-keyshortcuts=Y]');
  await copied(permanent);
  assert.equal(server.snapshots, 0, 'raw metadata should suffice');
  stage = 'compare the snapshot when a proxy hides the revision header';
  server.headers = false;
  await open(file);
  await click(line(3));
  await page.keyboard.press('y');
  await copied(permanent + '#L3');
  server.content = 'Changed';
  await click(line(2));
  await page.keyboard.press('y');
  await visible('.repository-file-header [role=status]::-p-text(Could not copy)');
  await copied(permanent + '#L3');
  server.content = text;
  server.headers = true;
  stage = 'ordinary text still opens in the editor';
  await click('.repository-edit-file');
  const editor = dialog + ' textarea[name=content]';
  await visible(editor);
  assert.equal(await page.$eval(editor, (field) => field.value), text);
  await dismiss();
  stage = 'inherited wildcard rules stay protected';
  await action('release/next', 'Unprotect branch');
  await visible(alert + '::-p-text(no editable project rule)');
  await visible(dialog + ' [data-related-rules] code::-p-text(release/*)');
  assert.equal(await page.$(confirm), null);
  await screen('inherited');
  await dismiss();
  stage = 'overlap introduced after review invalidates a grant';
  await action(feature, 'Protect branch');
  await fill(confirm, feature);
  server.rules.push({ ...server.rules[0], id: 12, name: 'feature/*' });
  await click(submit);
  await visible(alert + '::-p-text(overlapping rules changed)');
  assert.equal(await page.$(confirm), null);
  assert.equal(server.writes.length, 0);
  server.rules.pop();
  await dismiss();
  stage = 'protect and remove an exact branch rule';
  await action(feature, 'Protect branch');
  await fill(confirm, feature);
  await click(submit);
  await gone(dialog);
  await action(feature, 'Unprotect branch');
  await fill(confirm, feature);
  await click(submit);
  await gone(dialog);
  assert.deepEqual(server.writes, [
    { name: feature, merge_access_level: 40, push_access_level: 40, allow_force_push: false },
    { removeProtection: feature },
  ]);
  stage = 'cleanup stops when the approved target list changes';
  await cleanup();
  assert.deepEqual(
    await page.$$eval('[data-merged-review] bdi', (items) => items.map((node) => node.textContent)),
    ['done/a', 'done/b'],
  );
  await page.setViewport(mobile);
  assert.ok(await page.$eval(dialog, (node) => node.scrollWidth <= node.clientWidth));
  await screen('cleanup');
  await fill(confirm, path);
  const extra = { ...server.branches.at(-1), name: 'done/new' };
  server.branches.push(extra);
  await click(submit);
  await visible(alert + '::-p-text(Reopen the list)');
  assert.deepEqual(server.deletes, []);
  server.branches.pop();
  await dismiss();
  await page.setViewport(desktop);
  stage = 'partial failure shows the actual number of successful deletions';
  await cleanup();
  server.badBranch = 'done/b';
  await fill(confirm, path);
  await click(submit);
  await visible(alert + '::-p-text(Deleted 1 of 2)');
  assert.deepEqual(server.deletes, ['done/a']);
  await dismiss();
  stage = 'LFS cannot be edited as a pointer or sent as a raw multi-action update';
  await open(binary);
  const lfs = 'section[aria-label="Git LFS"]';
  const replace = lfs + ' button::-p-text(Replace file)';
  await visible(lfs);
  assert.equal(await page.$('.repository-edit-file'), null);
  assert.equal(await page.$('[data-source-line-code]'), null);
  await page.setViewport(mobile);
  assert.ok(await page.$eval(lfs, (node) => node.scrollWidth <= node.clientWidth));
  await screen('lfs');
  server.attrs = '*.other filter=lfs';
  await click(replace);
  await visible(alert + '::-p-text(git lfs pull)');
  assert.equal(await page.$(dialog + ' input[type=file]'), null);
  await dismiss();
  server.attrs = '*.bin filter=lfs diff=lfs merge=lfs -text';
  await click(replace);
  const upload = dialog + ' input[type=file]:enabled';
  await page.waitForSelector(upload);
  assert.equal(await page.$(dialog + ' button[name=stage]'), null);
  await page.$eval(upload, (input) => {
    const list = new DataTransfer();
    list.items.add(new File(['updated'], 'new.bin'));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await fill(dialog + ' [name=message]', 'Replace video');
  await screen('upload');
  await click(submit);
  await gone(dialog);
  assert.equal(server.writes.length, 3);
  assert.deepEqual(server.writes[2], {
    branch: 'main',
    commit_message: 'Replace video',
    last_commit_id: 'f'.repeat(40),
    encoding: 'base64',
    content: Buffer.from('updated').toString('base64'),
  });
  assert.deepEqual(server.errors, []);
  console.log(
    'Verified Shift ranges and permalink freshness, protected branch overlap, merged cleanup and dedicated Git LFS updates',
  );
} catch (error) {
  console.error(
    stage,
    page.url(),
    server.errors,
    server.writes,
    await page.evaluate(() => document.body.innerText.slice(-850)),
  );
  await screen('failure');
  throw error;
} finally {
  await browser.close();
}
