import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { host, projectId, iid, mrApiPath } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import { newFile } from '../images/fixture.mjs';
import { position, imageThreadFixture } from './fixture.mjs';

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
const base =
  (process.env.BASE ?? 'http://localhost:1420') +
  '/repository/' +
  projectId +
  '/merge-requests/' +
  iid;
const page = await browser.newPage();
const server = imageThreadFixture();
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const center = async (selector) => {
  await visible(selector);
  await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
};
const text = (selector) => page.$eval(selector, (el) => el.textContent);
const label = (x, y) =>
  messages['diff.imagePointHere'].replace('{{x}}', String(x)).replace('{{y}}', String(y));
const fits = async (selector) =>
  assert.ok(
    await page.$eval(selector, (node) => {
      const { left, right } = node.getBoundingClientRect();
      return node.scrollWidth <= node.clientWidth && left >= 0 && right <= innerWidth;
    }),
    selector + ' fits',
  );
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/image-threads-' + name + '-' + language + '.webp',
    });
};
const article = (name) => 'article[data-nav-path="' + name + '"]';
const card = article(newFile);
const before = card + ' [data-diff-review-unit=before]';
const after = card + ' [data-diff-review-unit=after]';
const viewer = 'dialog[open].diff-image-dialog';
const form = card + ' [data-review-draft=image]';
const target = ' [data-image-point-target]';
const choose = ' [data-image-pin-choose]';
const pin1 = ' [data-image-pin=image-1]';
const thread = (id) => card + ' [data-image-thread="' + id + '"]';
const post = form + ' button[aria-keyshortcuts="Control+Enter"]:enabled';
const edit = form + ' textarea';
const draft = form + ' [data-add-to-review]:enabled';
const place = async (root, x, y) => {
  await click(root + choose);
  await visible(root + target);
  const rect = await page.$eval(root + target, (el) => el.getBoundingClientRect().toJSON());
  await page.mouse.click(rect.left + x * rect.width, rect.top + y * rect.height);
  await visible(edit);
};
const checkPin = async (root) => {
  await visible(root + pin1);
  const [x, y] = await page.$eval(root, (el) => {
    const img = el.querySelector('img').getBoundingClientRect();
    const pin = el.querySelector('[data-image-pin=image-1]').getBoundingClientRect();
    return [
      (pin.left + pin.width / 2 - img.left) / img.width,
      (pin.top + pin.height / 2 - img.top) / img.height,
    ];
  });
  assert.ok(
    Math.abs(x - 0.25) < 0.005 && Math.abs(y - 0.25) < 0.005,
    'pin must match the image, not its outer frame: ' + [x, y],
  );
};
const desktop = { width: 1280, height: 800 };
const mobile = { width: 320, height: 680 };
let stage = 'setup';
try {
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => server.errors.push(error.message));
  await page.setViewport(desktop);
  if (language === 'fr')
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.evaluateOnNewDocument(
    (host, language) => {
      const account = {
        id: 'images',
        provider: 'gitlab',
        gitToken: 'test-private-header',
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
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  stage = 'only matching notes are attached to the current after image';
  await center(after);
  await checkPin(after);
  assert.equal(await page.$(before + choose), null);
  assert.equal(await page.$(before + ' [data-image-pin]'), null);
  assert.equal(await page.$$eval(after + ' [data-image-pin]', (nodes) => nodes.length), 2);
  assert.equal(await page.$$eval(card + ' [data-image-thread]', (nodes) => nodes.length), 6);
  assert.ok((await text(thread('image-2'))).includes(messages['common.resolved']));
  assert.ok((await text(thread('image-4'))).includes(messages['diff.imagePointDetached']));
  assert.ok((await text(card + ' header')).includes(messages['review.renamed']));
  assert.ok((await text(card + ' header')).includes(messages['diff.openInFiles']));
  await screen('markers');
  stage = 'keyboard coordinates stay on the image at its edge and Escape restores focus';
  await click(after + choose);
  await visible(after + target);
  await page.keyboard.down('Shift');
  for (let i = 0; i < 23; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 13; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.up('Shift');
  await visible(after + target + ' [aria-live]');
  assert.ok(await page.$eval(after + target, (el) => {
    const label = el.querySelector('[aria-live]').getBoundingClientRect();
    const bounds = el.getBoundingClientRect();
    return label.right < bounds.right && label.bottom < bounds.bottom;
  }));
  await page.keyboard.press('Escape');
  await gone(after + target);
  await visible(after + choose + ':focus');
  assert.equal(await page.$(edit), null);
  stage = 'pin opens a thread in the existing discussion editor';
  await click(after + pin1);
  await visible(thread('image-1') + '[aria-expanded=true]');
  await visible(card + ' .diff-image-threads .git-diff-discussion');
  await click(card + ' .diff-image-threads button::-p-text(' + messages['diff.reply'] + ')');
  await visible(card + ' .diff-image-threads textarea');
  await click(card + ' .diff-image-threads button::-p-text(' + messages['common.cancel'] + ')');
  await click(thread('image-1'));
  stage = 'image zoom preserves existing pins and attachment coordinates';
  await click(after + ' img');
  await checkPin(viewer);
  await click(viewer + ' [aria-label="' + messages['diff.zoomIn'] + '"]');
  await checkPin(viewer);
  await place(viewer, 0.75, 0.25);
  await gone(viewer);
  assert.ok((await text(form)).includes(label(336, 64)));
  const body = 'Please adjust the contrast here.';
  await page.locator(edit).fill(body);
  await click(after + choose);
  await visible(after + target);
  await page.focus(after + target);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await gone(after + target);
  assert.equal(await page.$eval(edit, (el) => el.value), body);
  assert.ok((await text(form)).includes(label(337, 64)));
  stage = 'stale base blocks publish without discarding the editor';
  server.stale = true;
  await click(post);
  await visible(form + ' [role=alert]');
  assert.ok((await text(form + ' [role=alert]')).includes(messages['diff.imagePointChanged']));
  assert.deepEqual(server.writes, []);
  assert.equal(await page.$eval(edit, (el) => el.value), body);
  await screen('stale');
  stage = 'publishes an exact image discussion and renders the returned pin';
  server.stale = false;
  const checks = server.checks;
  await click(post);
  await gone(form);
  assert.ok(server.checks > checks);
  assert.deepEqual(server.writes, [
    { path: mrApiPath + '/discussions', body: { body, position: position(337, 64) } },
  ]);
  await visible(after + ' [data-image-pin=image-51]');
  stage = 'keyboard positioning and image draft saved on a small screen';
  await page.setViewport(mobile);
  await center(after);
  await checkPin(after);
  await fits(card);
  await click(after + choose);
  await page.focus(after + target);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await visible(edit);
  await page.locator(edit).fill('Review later');
  await fits(form);
  await center(form);
  await screen('mobile');
  await click(draft);
  await gone(form);
  assert.deepEqual(server.writes[1], {
    path: mrApiPath + '/draft_notes',
    body: { note: 'Review later', position: position(224, 127) },
  });
  await visible(after + ' [data-image-pin=draft-52]:focus');
  await click(after + ' [data-image-pin=draft-52]');
  const saved = 'dialog.draft-review[open] [data-draft-id="52"]';
  await visible(saved);
  assert.ok((await text(saved)).includes('X 224, Y 127'));
  await screen('saved');
  await page.keyboard.press('Escape');
  await gone(saved);
  await page.setViewport(desktop);
  stage = 'no image notes on deleted files';
  await center(article('removed.svg'));
  await visible(article('removed.svg') + ' figure img');
  assert.equal(await page.$(article('removed.svg') + choose), null);
  stage = 'previous snapshots surface their own discussions read-only';
  await page.goto(base + '?version=40', { waitUntil: 'domcontentloaded' });
  await center(after);
  await visible(after + ' [data-image-pin=image-3]');
  assert.equal(await page.$(after + pin1), null);
  assert.equal(await page.$(after + choose), null);
  assert.equal(server.writes.length, 2);
  assert.deepEqual(server.errors, []);
  console.log(
    'MR image discussions, zoom, stale refs, keyboard pin movement, GitLab drafts and historical positions passed',
    language,
  );
} catch (error) {
  console.error(
    stage,
    server.writes,
    server.errors,
    await page.evaluate(() => document.body.innerText.slice(-1900)),
  );
  await screen('failure');
  throw error;
} finally {
  await browser.close();
}
