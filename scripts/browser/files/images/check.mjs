import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { currentHead, host, iid, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import { file, revision } from '../safety/fixture.mjs';
import { imageFixture, oldFile, newFile } from './fixture.mjs';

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
const base = (process.env.BASE ?? 'http://localhost:1420') + '/repository/' + projectId;
const page = await browser.newPage();
const server = imageFixture();
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const center = async (selector) => {
  await visible(selector);
  await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
};
const fits = async (selector) =>
  assert.ok(
    await page.$eval(selector, (node) => {
      const { left, right } = node.getBoundingClientRect();
      return node.scrollWidth <= node.clientWidth && left >= 0 && right <= innerWidth;
    }),
    selector + ' fits',
  );
const read = (name) => server.reads.filter((row) => row.name === name);
const checkText = (selector, key) =>
  page.waitForFunction(
    (selector, value) => document.querySelector(selector)?.textContent.includes(value),
    {},
    selector,
    messages[key],
  );
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/image-diff-' + name + '-' + language + '.webp',
    });
};
const desktop = { width: 1280, height: 800 };
const mobile = { width: 320, height: 680 };
const article = (name) => 'article[data-nav-path="' + name + '"]';
const card = article(newFile) + ' .diff-images';
const dialog = 'dialog[open].diff-image-dialog';
const mode = (name, target = card) => click(target + ' [data-image-mode=' + name + ']');
const stageSelector = card + ' [data-image-stage]';
const slider = card + ' input[type=range]';
const submit = 'dialog.repository-remote button[type=submit]:enabled';
let stage = 'setup';
try {
  page.setDefaultTimeout(9500);
  page.on('pageerror', (e) => server.errors.push(e.message));
  page.on('request', (req) => {
    if (req.url().includes('blocked.invalid') || req.url().includes('test-private-header'))
      server.errors.push('unsafe request');
  });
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
      const send = window.fetch;
      window.unsafeRequests = [];
      window.fetch = (input, init) => {
        const url = new URL(input.url ?? input, location.href);
        if (/\.(svg|png)\/raw$/.test(url.pathname) && init?.redirect !== 'error')
          window.unsafeRequests.push('redirect');
        return send.call(window, input, init);
      };
    },
    host,
    language,
  );
  await mockProxy(page, '*/git-proxy/' + host + '/*', server.handle);
  await page.goto(base + '/merge-requests/' + iid, { waitUntil: 'domcontentloaded' });
  stage = 'two GitLab snapshots and isolated SVG images';
  await center(card);
  await visible(card + ' [data-image-expand]');
  assert.deepEqual(read(oldFile), [{ name: oldFile, ref: 'current-base' }]);
  assert.deepEqual(read(newFile), [{ name: newFile, ref: currentHead }]);
  assert.deepEqual(
    await page.$$eval(card + ' figure figcaption', (nodes) =>
      nodes.map((node) => node.textContent),
    ),
    [messages['diff.before'], messages['diff.after']],
  );
  const loaded = await page.$$eval(card + ' figure img', async (nodes) =>
    Promise.all(
      nodes.map(async (img) => {
        const blob = await (await fetch(img.src)).blob();
        return [img.src.startsWith('blob:'), blob.type, img.naturalWidth, img.naturalHeight];
      }),
    ),
  );
  assert.deepEqual(loaded, [
    [true, 'image/png', 384, 228],
    [true, 'image/png', 448, 256],
  ]);
  const scale = await page.$$eval(card + ' figure img', (imgs) =>
    imgs.map((img) => img.getBoundingClientRect().width / img.naturalWidth),
  );
  assert.ok(Math.abs(scale[0] - scale[1]) < 0.001);
  assert.deepEqual(await page.evaluate(() => window.unsafeRequests), []);
  assert.equal(await page.evaluate(() => window.shouldNotExecute), undefined);
  await screen('split');
  stage = 'original viewer, zoom and focus restoration';
  const before = card + ' [data-diff-review-unit=before] button';
  await click(before + ' img');
  const zoom = dialog + ' [aria-label="' + messages['diff.zoomIn'] + '"]:enabled';
  await click(zoom);
  assert.equal(await page.$eval(dialog + ' output', (el) => el.textContent), '125%');
  await page.keyboard.press('Escape');
  await gone(dialog);
  assert.equal(await page.$eval(before, (el) => document.activeElement === el), true);
  stage = 'swipe with mouse and keyboard, overlay and difference';
  await mode('swipe');
  await visible(slider);
  await center(card);
  await screen('swipe');
  const rect = await page.$eval(stageSelector, (el) => el.getBoundingClientRect().toJSON());
  assert.ok(rect.width > 0 && rect.height > 0);
  await page.mouse.move(rect.left + rect.width / 2, rect.top + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.left + rect.width / 4, rect.top + rect.height / 2, { steps: 3 });
  await page.mouse.up();
  assert.equal(await page.$eval(slider, (el) => el.value), '25');
  assert.equal(await page.$(card + ' [data-diff-review-unit]'), null);
  await page.focus(slider);
  await page.keyboard.press('End');
  await visible(card + ' [data-diff-review-unit=before]');
  await page.keyboard.press('Home');
  await visible(card + ' [data-diff-review-unit=after]');
  await page.keyboard.press('ArrowRight');
  await mode('blend');
  assert.equal(
    await page.$eval(card + ' [data-layer=before]', (el) => getComputedStyle(el).opacity),
    '0.01',
  );
  await mode('difference');
  assert.equal(
    await page.$eval(card + ' [data-layer=before]', (el) => getComputedStyle(el).mixBlendMode),
    'difference',
  );
  assert.equal(await page.$(slider), null);
  await screen('difference');
  stage = 'synchronized full-screen zoom, modes and 320px';
  await click(card + ' [data-image-expand]');
  await visible(dialog + ' [data-image-stage=difference]');
  await click(zoom);
  assert.deepEqual(
    await page.$$eval(dialog + ' [data-layer] img', (imgs) =>
      imgs.map((el) => Math.round(el.getBoundingClientRect().width)),
    ),
    [560, 480],
  );
  await mode('split', dialog);
  await visible(dialog + ' [data-image-stage=split]');
  await mode('swipe', dialog);
  await page.$eval(dialog + ' input[type=range]', (el) => {
    el.value = '50';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.setViewport(mobile);
  await click(dialog + ' .diff-image-zoom button:nth-of-type(3)');
  await fits(dialog);
  await fits(dialog + ' .diff-image-toolbar');
  await screen('expanded');
  await page.keyboard.press('Escape');
  await gone(dialog);
  await center(card);
  await fits(card);
  await fits(card + ' .diff-image-toolbar');
  await screen('mobile');
  assert.equal(read(newFile).length, 1);
  assert.equal(read(oldFile).length, 1);
  stage = 'offline cache miss and retry after reconnecting';
  const retry = article('retry.svg');
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await center(retry);
  await checkText(retry, 'diff.imagesOffline');
  assert.equal(read('retry.svg').length, 0);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await visible(retry + ' figure img');
  assert.equal(read('retry.svg').length, 1);
  stage = 'added and deleted images, invalid, pointer and large image messages';
  await page.setViewport(desktop);
  for (const [name, key] of [
    ['removed.svg', 'diff.fileDoesNotExist'],
    ['new.svg', 'diff.fileDoesNotExist'],
    ['invalid.png', 'diff.imagesInvalid'],
    ['pointer.png', 'diff.imagesLfs'],
    ['large.svg', 'diff.imagesLarge'],
  ]) {
    const node = article(name);
    await center(node);
    await checkText(node, key);
    if (key === 'diff.fileDoesNotExist') await visible(node + ' figure img');
    assert.equal(await page.$(node + ' [data-image-expand]'), null);
  }
  assert.deepEqual(read('new.svg'), [{ name: 'new.svg', ref: currentHead }]);
  assert.deepEqual(read('removed.svg'), [{ name: 'removed.svg', ref: 'current-base' }]);
  stage = 'compare dialog uses the merged base and target';
  await page.goto(base + '/files?branch=main&file=' + file);
  await click('.repository-manage-branches');
  await click('.repository-branch-compare');
  await page.locator('dialog.repository-remote input[name=from]').fill(revision);
  await page.locator('dialog.repository-remote input[name=to]').fill(currentHead);
  await click(submit);
  await center(card);
  await visible(card + ' [data-image-expand]');
  await mode('swipe');
  await visible(slider);
  assert.equal(read(oldFile).at(-1).ref, revision);
  assert.equal(read(newFile).length, 2);
  await screen('compare');
  await click(card + ' [data-image-expand]');
  await visible(dialog + ' [data-image-stage=swipe]');
  await page.keyboard.press('Escape');
  await gone(dialog);
  await visible('dialog.repository-remote[open] ' + slider);
  assert.deepEqual(await page.evaluate(() => window.unsafeRequests), []);
  assert.deepEqual(server.errors, []);
  console.log(
    'MR and repository image comparison, SVG isolation, LFS, sizes, zoom and 320px layout passed',
    language,
  );
} catch (error) {
  console.error(
    stage,
    server.errors,
    server.reads,
    await page.evaluate(() => document.body.innerText.slice(-1400)),
  );
  await screen('failure');
  throw error;
} finally {
  await browser.close();
}
