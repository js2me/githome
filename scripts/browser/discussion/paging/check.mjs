import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { createFixture, filePath, host, iid, mrApiPath, projectId } from '../fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const locale = process.env.TEST_LANGUAGE ?? 'en';
const words = JSON.parse(
  readFileSync(new URL('../../../../src/shared/lib/i18n/locales/' + locale + '.json', import.meta.url)),
);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const fixture = createFixture({ secondFile: true });
const page = await browser.newPage();
const errors = [];
const url = base + '/repository/' + projectId + '/merge-requests/' + iid;
const changes = 240;
const second = 'src/features/session/settings.ts';
const path = (number) => 'src/services/cache/session-' + String(number).padStart(3, '0') + '.ts';
const tall = 114;
const extra = Array.from({ length: changes - 2 }, (_, i) => {
  const number = i + 3;
  const count = number === tall ? 165 : 5;
  const lines = Array.from(
    { length: count },
    (_, j) => '+export const session' + number + 'Key' + (j + 1) + ' = ' + (j + 1) + ';',
  );
  return {
    old_path: path(number),
    new_path: path(number),
    a_mode: '100644',
    b_mode: '100644',
    diff: '@@ -1 +1,' + (count + 1) + ' @@\n // Cache keys\n' + lines.join('\n'),
  };
});
const card = '.git-diff > article';
const file = (name) => card + '[data-nav-path="' + name + '"]';
const toggle = '.git-diff-single-toggle';
const mode = 'div:has(+ .git-diff) ' + toggle;
const next = '[data-pager=bottom] [data-page-step=next]';
const prev = '[data-pager=top] [data-page-step=previous]';
const mark = '[data-diff-review-toggle]';
const tree = '.changes-file-tree__nav';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS) {
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-paging-' + name + '.webp' });
  }
};
const expectAll = async () => {
  await page.waitForFunction(
    (selector, count) => document.querySelectorAll(selector).length === count,
    {},
    card,
    changes,
  );
  await visible(mode + '[aria-pressed=false]');
};
const expectPage = async (name, index) => {
  await page.waitForFunction(
    (selector, name, index, length) => {
      const articles = document.querySelectorAll(selector);
      const count = document.querySelector('[data-pager=top] span[aria-hidden=true]')?.textContent;
      return (
        articles.length === 1 &&
        articles[0].dataset.navPath === name &&
        articles[0].querySelector('header') &&
        count === index + ' / ' + length
      );
    },
    {},
    card,
    name,
    index,
    changes,
  );
};
const checkWidth = async () => {
  const clipped = await page.evaluate(() => {
    const defects = [];
    if (document.documentElement.scrollWidth > window.innerWidth) defects.push('page');
    for (const button of document.querySelectorAll(
      '.git-diff-file-header button, .git-diff-pager button, .git-diff-single-toggle',
    )) {
      const rect = button.getBoundingClientRect();
      if (rect.width && (rect.left < -1 || rect.right > window.innerWidth + 1))
        defects.push(button.outerHTML.slice(0, 240));
    }
    return defects;
  });
  assert.deepEqual(clipped, []);
};
let step = 'default layout';
try {
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.stack));
  await page.setViewport({ width: 1350, height: 850 });
  await page.evaluateOnNewDocument(
    (host, language) => {
      const account = {
        id: 'paging',
        provider: 'gitlab',
        gitlabUrl: 'https://' + host,
        gitToken: 'private-fixture',
      };
      localStorage.setItem('githome.language', language);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ activeId: account.id, items: [account] }),
      );
    },
    host,
    locale,
  );
  await mockProxy(page, '*/git-proxy/' + host + '/*', (request) =>
    fixture.handle({
      ...request,
      respond: (response) => {
        const path = new URL(request.url()).pathname.replace('/git-proxy/' + host, '');
        if (response.contentType !== 'application/json') return request.respond(response);
        let data = JSON.parse(response.body);
        if (path === mrApiPath) data.changes_count = String(changes);
        else if (path === mrApiPath + '/diffs') data = data.concat(extra);
        else if (path === mrApiPath + '/versions/41') data.diffs.push(...extra);
        else if (path.endsWith('/diffs_batch.json')) data.diff_files.push(...extra);
        return request.respond({ ...response, body: JSON.stringify(data) });
      },
    }),
  );
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await expectAll();
  await visible(file(filePath) + ' header');
  await page.keyboard.press('j');
  assert.equal(await page.$$eval(card, (els) => els.length), changes);
  await screen('all');
  step = 'switch in place from a virtual row';
  const target = file(path(tall));
  await page.$eval(target, (el) => el.scrollIntoView({ block: 'start' }));
  await visible(target + ' header');
  await page.$eval(target, (el) =>
    window.scrollBy({ top: el.getBoundingClientRect().top + 1200, behavior: 'instant' }),
  );
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.hasAttribute('data-diff-active'),
    {},
    target,
  );
  await pause(400);
  const readingPosition = () => page.$eval(target, (el) => el.getBoundingClientRect().top);
  const original = await readingPosition();
  assert.ok(original < -500);
  await click(target + ' ' + toggle);
  await expectPage(path(tall), tall);
  await pause(460);
  assert.ok(
    Math.abs((await readingPosition()) - original) < 4,
    'lost the current line entering single-file mode',
  );
  await screen('middle');
  await click(target + ' ' + toggle);
  await expectAll();
  await pause(460);
  assert.ok(
    Math.abs((await readingPosition()) - original) < 4,
    'lost the current line returning to all files',
  );
  await click(target + ' ' + toggle);
  await expectPage(path(tall), tall);
  step = 'keyboard, buttons and tree';
  await page.keyboard.press('j');
  await expectPage(path(tall + 1), tall + 1);
  await page.keyboard.press('k');
  await expectPage(path(tall), tall);
  await page.keyboard.press(']');
  await expectPage(path(tall + 1), tall + 1);
  await page.keyboard.press('[');
  await expectPage(path(tall), tall);
  await click(next);
  await expectPage(path(tall + 1), tall + 1);
  await click(prev);
  await expectPage(path(tall), tall);
  await click(next);
  await expectPage(path(tall + 1), tall + 1);
  await checkWidth();
  await screen('desktop');
  step = 'retain tree filter and short file position';
  const filter = '.changes-file-tree__search-input';
  const current = file(path(tall + 1));
  await page.type(filter, 'session-115');
  await visible(tree + ' [title="' + path(tall + 1) + '"]');
  const oldTop = await page.$eval(current, (el) => el.getBoundingClientRect().top);
  await click(current + ' ' + toggle);
  await expectAll();
  await pause(450);
  const top = await page.$eval(current, (el) => el.getBoundingClientRect().top);
  assert.ok(Math.abs(oldTop - top) < 4, 'lost the current short file on return: ' + oldTop + ' vs ' + top);
  assert.equal(await page.$eval(filter, (el) => el.value), 'session-115');
  await click(current + ' ' + toggle);
  await expectPage(path(tall + 1), tall + 1);
  assert.equal(await page.$eval(filter, (el) => el.value), 'session-115');
  await page.focus(filter);
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await page.$eval(filter, (el) => el.blur());
  step = 'full-text search outside the current file';
  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  await visible('.git-diff-find-bar input');
  await page.keyboard.type('session240Key4');
  await expectPage(path(changes), changes);
  await visible(next + ':disabled');
  await screen('search');
  await page.keyboard.press('Escape');
  step = 'tree navigation';
  await page.$eval(tree, (el) => {
    el.scrollTop = 0;
  });
  await click(tree + ' [data-changes-file-id]::-p-text(session-state.ts)');
  await expectPage(filePath, 1);
  await visible(prev + ':disabled');
  step = 'edits and replies';
  const note = '.git-diff-discussion article textarea';
  const reply = '.git-diff-discussion textarea[placeholder="' + words['diff.writeAReply'] + '"]';
  await click('.git-diff-discussion button[aria-label="' + words['review.editComment'] + '"]');
  await visible(note);
  await page.focus(note);
  await page.keyboard.press('End');
  await page.keyboard.type(' pending jk[]');
  const pending = await page.$eval(note, (el) => el.value);
  await click('.git-diff-discussion button::-p-text(' + words['diff.reply'] + ')');
  await visible(reply);
  await page.type(reply, 'Reply jk[]');
  await click(next);
  await expectPage(second, 2);
  await click(prev);
  await expectPage(filePath, 1);
  await visible(note);
  await visible(reply);
  assert.equal(await page.$eval(note, (el) => el.value), pending);
  assert.equal(await page.$eval(reply, (el) => el.value), 'Reply jk[]');
  step = 'file comment and input shortcuts';
  const comment = '[data-review-draft=file] textarea';
  await click(file(filePath) + ' header button[title="' + words['diff.fileComment'] + '"]');
  await visible(comment);
  await page.type(comment, 'Inspect jk[]');
  await expectPage(filePath, 1);
  await click(next);
  await expectPage(second, 2);
  await click(prev);
  await expectPage(filePath, 1);
  await visible(comment);
  assert.equal(await page.$eval(comment, (el) => el.value), 'Inspect jk[]');
  await screen('draft');
  step = 'marking viewed';
  await click(file(filePath) + ' ' + mark);
  await visible(file(filePath) + ' ' + mark + '[aria-pressed=true]');
  await expectPage(filePath, 1);
  await click(next);
  await expectPage(second, 2);
  await click(prev);
  await expectPage(filePath, 1);
  await visible(file(filePath) + ' ' + mark + '[aria-pressed=true]');
  await visible(comment);
  step = 'preference and deep link';
  await page.goto(url + '?file=' + encodeURIComponent(path(175)), { waitUntil: 'domcontentloaded' });
  await expectPage(path(175), 175);
  step = 'global settings';
  const dialog = 'dialog[aria-labelledby="settings-title"][open]';
  await click('button[aria-label="' + words['settings.title'] + '"][aria-haspopup=dialog]');
  await click(dialog + ' nav button::-p-text(' + words['review.review'] + ')');
  await visible(dialog + ' [data-review-one-file]:checked');
  await screen('settings');
  await click(dialog + ' [data-review-one-file]');
  await page.keyboard.press('Escape');
  await expectAll();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expectAll();
  await visible(file(path(175)) + ' header');
  await click(file(path(175)) + ' ' + toggle);
  await expectPage(path(175), 175);
  step = 'touch viewport';
  await page.setViewport({ width: 320, height: 740, hasTouch: true });
  await expectPage(path(175), 175);
  await pause(450);
  await page.$eval(mode, (el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await visible(mode);
  await checkWidth();
  await screen('mobile');
  await click(next);
  await expectPage(path(176), 176);
  await click(mode);
  await expectAll();
  await pause(430);
  await page.$eval(mode, (el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await checkWidth();
  await screen('mobile-all');
  assert.deepEqual(errors, []);
  assert.deepEqual(fixture.writes, []);
  console.log('Passed single-file MR review, ' + changes + ' files, ' + locale);
} catch (error) {
  console.error(step, errors);
  await screen('error');
  console.error(
    await page.evaluate(() => ({
      cards: document.querySelectorAll('.git-diff > article').length,
      active: document.querySelector('.git-diff > article[data-diff-active]')?.dataset.navPath,
      first: document.querySelector('.git-diff > article')?.dataset.navPath,
      top: window.scrollY,
      focus: document.activeElement?.tagName,
      sample: document.body.innerText.slice(0, 450),
      menus: [...document.querySelectorAll('dialog[open],[role=menu],.git-diff-find-bar')].map(
        (el) => el.className,
      ),
      pager: document.querySelector('[data-pager=top]')?.innerText,
    })),
  );
  throw error;
} finally {
  await browser.close();
}
