import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { currentHead, host, iid, mrApiPath, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import { createReportsFixture } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const data = createReportsFixture();
const errors = [];
const detail = base + '/repository/' + projectId + '/merge-requests/' + iid;
const dialog = 'dialog.mr-merge-dialog[open]';
const controls = dialog + ' .mr-merge-dialog__actions button:last-child:not(.mr-merge-dialog__cancel)';
const summary = '[data-mr-reports=panel]';
const train = '[data-report-toggle=train]';
const checks = '[data-report-toggle=external]';
const refresh = '[data-report-refresh]';
const position = '[data-train-position="4"]';
const trigger = 'button.mr-merge-action';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
const count = (selector, n) =>
  page.waitForFunction((s, c) => document.querySelectorAll(s).length === c, {}, selector, n);
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/mr-reports-' + name + '.webp' });
};
const fit = async () => {
  const invalid = await page.$eval(dialog, (element) =>
    [
      element,
      ...element.querySelectorAll(
        '.mr-merge-dialog__body,.mr-merge-dialog__footer,.mr-report-content,.mr-report-list,.mr-report-list li',
      ),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.className),
  );
  assert.deepEqual(invalid, []);
  assert.equal(
    await page.$eval(
      dialog,
      (el) =>
        el.querySelector('.mr-merge-dialog__footer').getBoundingClientRect().bottom <= innerHeight + 1,
    ),
    true,
  );
};
const scroll = (selector) => page.$eval(selector, (el) => el.scrollIntoView({ block: 'center' }));
const desktop = { width: 1440, height: 930 };
const verifyHeader = async () => {
  await visible('[data-review-action=approve]');
  await page.evaluate(() => document.fonts.ready);
  const layout = await page.evaluate(() => {
    const approval = document.querySelector('[data-review-action=approve] span');
    const actions = approval.closest('.mr-review-actions');
    const branches = [...document.querySelectorAll('.mr-overview-header button span.truncate')];
    return {
      wordsIntact: approval.clientHeight <= parseFloat(getComputedStyle(approval).lineHeight) + 1,
      actionsFit: actions.scrollWidth <= actions.clientWidth + 1,
      targetVisible: branches.some(
        (item) => item.textContent === 'release/next' && item.scrollWidth <= item.clientWidth + 1,
      ),
    };
  });
  assert.deepEqual(layout, { wordsIntact: true, actionsFit: true, targetVisible: true });
};
const reload = async (account) => {
  await page.goto(detail + '?account=' + account, { waitUntil: 'domcontentloaded' });
  await visible(trigger);
};
let step = 'on-demand only';
try {
  page.setDefaultTimeout(11000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/src/'))
      errors.push(response.status() + ' ' + response.url());
  });
  await page.setViewport(desktop);
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        id: new URL(location.href).searchParams.get('account') || 'reports',
        provider: 'gitlab',
        gitlabUrl: 'https://' + host,
        gitToken: 'private-fixture',
      };
      localStorage.setItem('githome.language', lang);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ activeId: account.id, items: [account] }),
      );
    },
    host,
    lang,
  );
  await mockProxy(page, '*/git-proxy/*', data.handle);
  await reload('reports');
  await visible(summary + ' ' + train);
  for (const width of [320, 1140, desktop.width]) {
    await page.setViewport({ width, height: desktop.height });
    await verifyHeader();
    if (width === 320) await screen('mobile-overview');
  }
  assert.deepEqual(data.reads, []);
  await click(summary + ' ' + train);
  await visible(position);
  assert.deepEqual(
    data.reads.map(([kind, param]) => [kind, param.page, param.scope, param.sort]),
    [
      ['train', '1', 'active', 'asc'],
      ['train', '2', 'active', 'asc'],
    ],
  );
  await count('[data-train-entry]', 5);
  assert.deepEqual(
    await page.$$eval('[data-train-entry]', (els) => els.map((el) => Number(el.dataset.trainEntry))),
    [5, 6, 7, 8, 9],
  );
  assert.ok(await page.$('[data-train-entry="7"][aria-current=step]'));
  const links = await page.$$eval('[data-train-entry] a', (els) => els.map((el) => el.href));
  assert.ok(links.includes(base + '/repository/77/merge-requests/6?account=reports'));
  assert.ok(links.includes('https://' + host + '/team/session/-/pipelines/144'));
  assert.ok(links.every((link) => !link.includes('untrusted') && !link.includes('private')));
  await scroll(position);
  await screen('panel');
  await click('[data-train-all]');
  await count('[data-train-entry]', 7);
  await click('[data-train-all]');
  await count('[data-train-entry]', 5);
  step = 'merge dialog queue';
  await click('[data-train-manage]');
  await visible(dialog + ' ' + position);
  await fit();
  await scroll(position);
  await screen('queue');
  assert.deepEqual(data.writes, []);
  step = 'external checks, redaction and explicit confirmation';
  await click(dialog + ' ' + checks);
  await count('[data-check-id]', 3);
  await count('[data-check-retry]', 1);
  await click('[data-check-retry]');
  await visible('[data-check-confirm]');
  await visible(controls + ':disabled');
  const text = await page.$eval('[data-report-open]', (el) => el.innerText);
  assert.ok(text.includes('audit.example.test') && text.includes(currentHead.slice(0, 10)));
  assert.doesNotMatch(text, /secret|internal|private|vote\.example/);
  await scroll('[data-check-confirm]');
  await fit();
  await screen('checks');
  await page.setViewport({ width: 320, height: 640 });
  await scroll('[data-check-confirm]');
  await fit();
  await screen('mobile-confirm');
  await click('[data-check-cancel]');
  await hidden('[data-check-confirm]');
  assert.deepEqual(data.writes, []);
  step = 'stale head, changed check, loss of permission';
  for (const reason of ['sha', 'role', 'changed']) {
    await click('[data-check-retry]');
    await visible('[data-check-confirm]');
    if (reason === 'sha') data.head = 'd'.repeat(40);
    if (reason === 'role') data.role = 20;
    if (reason === 'changed') data.checks[0].status = 'passed';
    await click('[data-check-confirm]');
    await visible('[data-report-error]');
    assert.deepEqual(data.writes, []);
    data.role = 40;
    data.head = currentHead;
    data.checks[0].status = 'failed';
    await click(refresh);
    await visible('[data-check-retry]:enabled');
  }
  step = 'ask GitLab to retry and observe the actual result';
  await click('[data-check-retry]');
  await click('[data-check-confirm]');
  await visible('[data-report-accepted]');
  await visible('[data-check-id="1"][data-check-status=pending]');
  await count('[data-check-retry]', 0);
  assert.deepEqual(data.writes, [['POST', mrApiPath + '/status_checks/1/retry', '']]);
  data.checks[0].status = 'passed';
  await click(refresh);
  await visible('[data-check-id="1"][data-check-status=passed]');
  await scroll('[data-check-id="1"]');
  await fit();
  await screen('mobile-result');
  step = 'train recovery after access errors';
  data.trainError = 403;
  await click(dialog + ' ' + train);
  await visible('[data-report-error]');
  await count('[data-train-entry]', 0);
  data.trainError = 0;
  await click(refresh);
  await visible(position);
  await fit();
  await scroll('[data-train-entry="7"]');
  await screen('mobile-queue');
  await page.setViewport(desktop);
  step = 'cancel only the expected train entry';
  data.train[3].id = 111;
  await click(controls);
  await visible(dialog + ' .mr-merge-dialog__error');
  assert.equal(data.writes.length, 1);
  data.train[3].id = 101;
  await click(dialog + ' .mr-merge-dialog__error button');
  await visible(controls + ':enabled');
  await click(controls);
  await hidden(dialog);
  assert.deepEqual(data.writes.at(-1), ['POST', mrApiPath + '/cancel_auto_merge', '{}']);
  await visible(trigger + ':not([data-merge-tone=scheduled])');
  step = 'do not silently bypass a train; submit reviewed SHA through normal merge action';
  await click(trigger);
  await visible(dialog + ' ' + train);
  await click(dialog + ' ' + train);
  await visible('[data-train-position="0"]');
  data.strategy = null;
  await click(controls);
  await visible(dialog + ' .mr-merge-dialog__error');
  assert.equal(data.writes.length, 2);
  data.strategy = 'MERGE_TRAIN';
  await click(dialog + ' .mr-merge-dialog__error button');
  await visible(controls + ':enabled');
  await click(controls);
  await hidden(dialog);
  assert.equal(data.writes.length, 3);
  assert.equal(data.writes.at(-1)[1].strategy, 'MERGE_TRAIN');
  assert.equal(data.writes.at(-1)[1].sha, currentHead);
  step = 'no retry for reporters, and no late result after collapse';
  data.role = 20;
  data.checks[0].status = 'failed';
  await reload('reader');
  await visible(summary + ' ' + checks);
  await count(summary + ' ' + train, 0);
  await click(summary + ' ' + checks);
  await count('[data-check-id]', 3);
  await count('[data-check-retry]', 0);
  data.hold = Promise.withResolvers();
  await click(refresh);
  await visible(refresh + ':disabled');
  await click(summary + ' ' + checks);
  data.hold.resolve();
  await pause(120);
  await count('[data-check-id]', 0);
  step = 'no extra calls or empty reports on unsupported projects';
  data.capabilities = false;
  data.failedChecks = false;
  data.scheduled = false;
  data.strategy = null;
  data.reads.length = 0;
  await reload('free');
  await count(summary, 0);
  assert.deepEqual(data.reads, []);
  assert.deepEqual(errors, []);
  console.log('Merge train and external status checks passed', lang);
} catch (error) {
  console.error(
    step,
    page.url(),
    await page.evaluate(() => document.body.innerText.slice(0, 3450)),
    data.writes,
    errors,
  );
  await screen('failure');
  throw error;
} finally {
  data.hold?.resolve();
  await browser.close();
}
