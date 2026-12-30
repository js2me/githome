import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { host, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import { binary, projectUrl } from '../safety/fixture.mjs';
import { lockFixture, lock, pathLock } from './fixture.mjs';

const language = process.env.TEST_LANGUAGE ?? 'en';
const messages = JSON.parse(
  readFileSync(
    new URL('../../../../src/shared/lib/i18n/locales/' + language + '.json', import.meta.url),
    'utf8',
  ),
);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const base = process.env.BASE ?? 'http://localhost:1420';
const page = await browser.newPage();
const server = lockFixture();
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/file-locks-' + name + '-' + language + '.webp',
    });
};
const dialog = 'dialog[open][data-mode=locks]';
const paths = dialog + ' [data-default-locks]';
const exclusive = dialog + ' [data-exclusive-lock]';
const request = dialog + ' [data-lock-request]';
const reload = dialog + ' [data-lock-reload]:enabled';
const submit = dialog + ' [data-lock-submit]:enabled';
const status = dialog + ' .repository-lock-panel [role=status]';
const checkText = async (selector, value) =>
  page.waitForFunction(
    (target, text) => document.querySelector(target)?.textContent.includes(text),
    {},
    selector,
    value,
  );
const fits = async (selector) =>
  assert.ok(
    await page.$eval(selector, (node) => {
      const { left, right } = node.getBoundingClientRect();
      return node.clientWidth >= node.scrollWidth && left >= 0 && right <= innerWidth;
    }),
    selector + ' should fit',
  );
const desktop = { width: 1280, height: 800 };
const mobile = { width: 320, height: 680 };
const refresh = async () => {
  await click(reload);
  await visible(reload);
};
let stage = 'setup';
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => server.errors.push(error.message));
  await page.setViewport(desktop);
  await page.evaluateOnNewDocument(
    (host, language) => {
      const account = {
        id: 'primary',
        provider: 'gitlab',
        gitToken: 'fixture',
        gitlabUrl: 'https://' + host,
      };
      localStorage.setItem('githome.language', language);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ activeId: account.id, items: [account] }),
      );
    },
    host,
    language,
  );
  await mockProxy(page, '*/git-proxy/' + host + '/*', server.handle);
  await page.goto(
    base +
      '/repository/' +
      projectId +
      '/files?' +
      new URLSearchParams({ branch: 'feature/report', file: binary }),
  );
  await visible('section[aria-label="Git LFS"]');
  assert.equal(server.requests, 0);
  stage = 'directory descendant locks and GitLab handoff';
  server.rows = [pathLock(binary), pathLock('assets/subfolder', '22')];
  await page.hover('.repository-files-tree button[aria-expanded]');
  await click('[data-directory-menu=assets]');
  await click('[data-directory-locks=assets]');
  await checkText(paths, '@daniel');
  assert.equal(await page.$$eval(paths + ' li', (nodes) => nodes.length), 2);
  assert.equal(
    await page.$eval(paths + ' a', (link) => link.href),
    projectUrl + '/-/tree/main/assets?ref_type=heads',
  );
  assert.equal(await page.$(exclusive), null);
  assert.equal(server.requests, 0);
  await screen('folder');
  await page.keyboard.press('Escape');
  await gone(dialog);
  stage = 'parent lock blocks action, same-name foreign exclusive lock cannot be released';
  server.rows = [pathLock('assets')];
  server.lock = lock;
  await click('.repository-file-header button[aria-label="' + messages['files.fileActions'] + '"]');
  await click('[data-file-locks]');
  await checkText(paths, '@daniel');
  await checkText(paths, messages['files.lockParent']);
  await checkText(exclusive, messages['files.lockOther']);
  assert.equal(
    await page.$eval(paths + ' a', (link) => link.href),
    projectUrl + '/-/blob/main/' + binary + '?ref_type=heads',
  );
  assert.equal(await page.$(request), null);
  await screen('parent');
  await page.setViewport(mobile);
  await fits(dialog);
  await fits(paths);
  await fits(exclusive);
  await screen('mobile');
  stage = 'cancel makes no changes';
  server.rows = [];
  server.lock = null;
  await refresh();
  await click(request);
  await visible(submit);
  await fits(dialog);
  await screen('confirm');
  await click(dialog + ' footer button:first-of-type');
  await visible(request);
  assert.deepEqual(server.writes, []);
  stage = 'a lock obtained by another user invalidates confirmation';
  await click(request);
  await visible(submit);
  server.lock = lock;
  await click(submit);
  await checkText(dialog + ' [role=alert]', messages['files.lockChanged']);
  assert.equal(await page.$(submit), null);
  assert.deepEqual(server.writes, []);
  stage = 'exclusive lock and unlock require separate confirmations and fresh status';
  server.lock = null;
  server.denied = true;
  await refresh();
  await checkText(paths, messages['files.lockTier']);
  await click(request);
  await click(submit);
  await checkText(status, messages['files.lockCreated']);
  assert.deepEqual(server.writes, [{ path: binary }]);
  await checkText(exclusive, '@julia');
  await screen('owned');
  await click(request);
  await checkText(dialog + ' [data-lock-confirm]', messages['files.unlockAsk']);
  await click(submit);
  await checkText(status, messages['files.lockRemoved']);
  await checkText(exclusive, messages['files.lockFree']);
  assert.deepEqual(server.writes, [{ path: binary }, { force: false }]);
  stage = 'disabled Git LFS';
  server.disabled = true;
  await refresh();
  await checkText(exclusive, messages['files.lockDisabled']);
  assert.equal(await page.$(request), null);
  assert.deepEqual(server.errors, []);
  console.log(
    'File and directory lock ownership, GitLab links, stale confirmation, Git LFS create/release and 320px layout passed',
    language,
  );
} catch (error) {
  console.error(
    stage,
    server.errors,
    server.writes,
    await page.evaluate(() => document.body.innerText.slice(-800)),
  );
  await screen('failure');
  throw error;
} finally {
  await browser.close();
}
