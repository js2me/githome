import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { createFixture, filePath, host, iid, projectId } from '../fixture.mjs';

const sync = '[data-gitlab-review-sync]';
const dialog = 'dialog[aria-labelledby="settings-title"][open]';
const card = '[data-review-privacy]';
const second = 'src/features/session/settings.ts';
const toggle = (path) => '.git-diff-file[data-nav-path="' + path + '"] [data-diff-review-toggle]';
const key =
  'githome:gitlab-review-local:' + JSON.stringify(['private', 'https://' + host, null, projectId, iid, 21]);

export async function checkReviewPrivacy({ browser, base, check }) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const fixture = createFixture({ secondFile: true });
  const errors = [];
  const writes = [];
  const read = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  const waitForMark = (path, checked) =>
    page.waitForSelector(toggle(path) + '[aria-pressed="' + checked + '"]:not([aria-busy]):enabled');
  const screen = async (name) => {
    if (process.env.GITHOME_SCREENSHOTS)
      await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/' + name + '.webp' });
  };
  const openSettings = async (label = 'Settings', review = 'Review') => {
    await page.locator('button[aria-label="' + label + '"][aria-haspopup=dialog]').click();
    await page.locator(dialog + ' nav button::-p-text(' + review + ')').click();
    await page.waitForSelector(sync, { visible: true });
    await page.$eval(card, (el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    assert.equal(
      await page.$eval(dialog, (el) => el.scrollTop),
      0,
      'The settings title and close button must stay visible',
    );
  };
  const closeSettings = async () => {
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true });
  };
  let step = 'open and mark a file locally';
  try {
    page.setDefaultTimeout(18000);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewport({ width: 1280, height: 800 });
    await mockProxy(page, '*/git-proxy/*', (request) => {
      const path = new URL(request.url()).pathname;
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
        !path.endsWith('/api/graphql') &&
        !path.endsWith('/api/v4/markdown')
      ) {
        writes.push(request.method() + ' ' + path);
      }
      return fixture.handle(request);
    });
    await page.evaluateOnNewDocument((host) => {
      if (
        window !== window.top ||
        location.origin === 'null' ||
        localStorage.getItem('githome:connections')
      )
        return;
      localStorage.setItem('githome.language', 'en');
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({
          items: [
            { id: 'private', provider: 'gitlab', gitToken: 'private-token', gitlabUrl: 'https://' + host },
          ],
          activeId: 'private',
        }),
      );
    }, host);
    await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid, {
      waitUntil: 'domcontentloaded',
    });
    await waitForMark(filePath, false);
    await page.click(toggle(filePath));
    await waitForMark(filePath, true);
    await page.locator('.mr-overview-segments button::-p-text(Discussion)').click();
    await page.waitForFunction((key) => !!JSON.parse(localStorage.getItem(key))?.s, {}, key);
    const local = await read();
    assert.ok(local.o);
    assert.deepEqual(
      local.f.map((file) => file.path),
      [filePath],
    );
    assert.equal(JSON.stringify(local).includes('private-token'), false);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForMark(filePath, true);
    await page.locator('.auto-review-toggle[aria-checked="false"]').click();
    await openSettings();
    assert.equal(await page.$eval(sync, (element) => element.checked), false);
    assert.ok(
      await page.$eval(
        card,
        (element) =>
          element.innerText.includes('Anyone who can read the MR') &&
          element.innerText.includes('discussion.gitlab.test'),
      ),
    );
    await screen('mr-review-local');
    assert.deepEqual(writes, []);
    check(
      'Reading an MR, opening discussions, marking a file and reloading make no GitLab writes by default',
      true,
    );

    step = 'switch to publishing without uploading local activity';
    await page.click(sync);
    await page.waitForSelector(card + ' details[open]');
    await screen('mr-review-sync');
    await closeSettings();
    await waitForMark(filePath, false);
    await page.waitForSelector('.auto-review-toggle[aria-checked="false"]');
    // Let the note batch window elapse. Opting in alone must not publish anything.
    await pause(500);
    assert.deepEqual(writes, []);
    await page.click(toggle(second));
    await waitForMark(second, true);
    assert.deepEqual(
      writes.map((write) => write.split(' ')[0]),
      ['POST'],
    );
    assert.ok(fixture.reviewNote.body.includes(second));
    assert.equal(fixture.reviewNote.body.includes(filePath), false);
    assert.equal(fixture.reviewNote.body.includes('"o":'), false);
    assert.equal(fixture.reviewNote.body.includes('"s":'), false);
    assert.deepEqual((await read()).f, local.f);
    check('Opt-in publishes only a new mark, without the local files, opening time or read cursor', true);

    step = 'return to local mode without changing the GitLab comment';
    await openSettings();
    await page.click(sync);
    await closeSettings();
    await waitForMark(filePath, true);
    await waitForMark(second, false);
    const old = fixture.reviewNote.body;
    await page.evaluate((key) => localStorage.removeItem(key), key);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForMark(second, true);
    const summary = '[data-diff-reviewed-stack]:not([open]) > summary';
    if (await page.$(summary)) await page.click(summary);
    await page.click(toggle(second));
    await waitForMark(second, false);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForMark(second, false);
    assert.deepEqual((await read()).f, []);
    assert.equal(fixture.reviewNote.body, old);
    assert.equal(writes.length, 1);
    check(
      'Local marks stay separate, older comments can seed a new device and clearing a mark never edits them',
      true,
    );

    step = 'read the privacy notice on a narrow phone';
    await page.setViewport({ width: 320, height: 680, hasTouch: true });
    for (const [language, label, review] of [
      ['ru', 'Настройки', 'Ревью'],
      ['fr', 'Paramètres', 'Revue'],
      ['zh-CN', '设置', '审查'],
    ]) {
      await page.evaluate((language) => localStorage.setItem('githome.language', language), language);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await openSettings(label, review);
      const fits = await page.$eval(card, (element) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.left >= 0 &&
          rect.right <= innerWidth &&
          element.scrollWidth <= element.clientWidth + 1 &&
          element.querySelector('#review-sync-explanation').innerText.trim().length > 30 &&
          !element.innerText.includes('reviewPrivacy.')
        );
      });
      assert.ok(fits, language);
      await screen('mr-review-' + language);
      await closeSettings();
    }
    assert.equal(writes.length, 1);
    assert.deepEqual(errors, []);
    check('GitLab sync disclosure and account fit a 320 px phone in Russian, French and Chinese', true);

    step = 'clear marks and consent when a mock account is removed';
    await page.setViewport({ width: 1280, height: 800, hasTouch: false });
    await page.evaluate(() => localStorage.setItem('githome.language', 'en'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForMark(filePath, false);
    await page.click(toggle(filePath));
    await waitForMark(filePath, true);
    await openSettings();
    await page.click(sync);
    await page.locator(dialog + ' nav button::-p-text(Accounts)').click();
    await page.locator('#settings-accounts form button::-p-text(Delete)').click();
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('githome:connections')).items.length === 0,
    );
    assert.equal(await read(), null);
    assert.equal(await page.evaluate(() => localStorage.getItem('githome:gitlab-review-sync')), null);
    assert.equal(writes.length, 1);
    assert.deepEqual(errors, []);
    check(
      'Removing a GitLab connection clears its saved progress and consent without touching the remote note',
      true,
    );
  } catch (error) {
    await screen('mr-privacy-failed').catch(() => {});
    const details = await page.evaluate(() => document.body.innerText.slice(-1050)).catch(() => '');
    check('Review privacy should ' + step, false, [page.url(), error.stack, details, ...errors].join('\n'));
  } finally {
    if (browser.connected) await context.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    await checkReviewPrivacy({
      browser,
      base: process.env.BASE ?? 'http://localhost:1420',
      check(label, passed, details) {
        if (passed) console.log('✓ ' + label);
        else {
          console.error('✗ ' + label + '\n' + details);
          process.exitCode = 1;
        }
      },
    });
  } finally {
    await browser.close();
  }
}
