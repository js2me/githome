import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { host, iid, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import { timeFixture } from './fixture.mjs';

const lang = process.env.TEST_LANGUAGE ?? 'en';
const base = process.env.BASE ?? 'http://localhost:1420';
const shots = process.env.GITHOME_SCREENSHOTS;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const state = timeFixture();
const dialog = '[data-time-dialog][open]';
const action = (kind) => dialog + ' [data-time-action=' + kind + ']';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const absent = (selector) => page.waitForSelector(selector, { hidden: true });
const duration = dialog + ' [name=duration]';
const submit = '[data-time-submit]';
const back = '[data-time-back]';
const escape = () => page.keyboard.press('Escape');
const fill = (selector, text) => page.locator(selector).fill(text);
const rows = (count) =>
  page.waitForFunction(
    (count) => document.querySelectorAll('[data-time-list] [data-time-entry]').length === count,
    {},
    count,
  );
const stable = () => visible('[data-time-refresh]:enabled');
const afterSave = async (kind) => {
  await visible('[data-time-notice]');
  await stable();
  assert.equal(state.mutations.at(-1)[0], kind);
  assert.equal(await page.$(dialog + ' [role=alert]'), null);
};
const fit = async (name) => {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(
    await page.$$eval(
      '[data-time-dialog][open], [data-time-dialog] .gh-dialog-body, [data-time-dialog] footer',
      (items) =>
        items
          .filter(
            (node) =>
              node.scrollWidth > node.clientWidth + 1 ||
              node.getBoundingClientRect().bottom > innerHeight + 1 ||
              node.getBoundingClientRect().top < 0,
          )
          .map((node) => node.className),
    ),
    [],
  );
  if (shots) {
    await mkdir(join(shots, 'time'), { recursive: true });
    await page.screenshot({ path: join(shots, 'time', lang + '-' + name + '.webp') });
  }
};
let step = 'open';
try {
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(45000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1370, height: 845 });
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        id: 'time',
        provider: 'gitlab',
        gitlabUrl: 'https://' + host,
        gitToken: 'fixture',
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
  await mockProxy(page, '*/git-proxy/*', state.handle);
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid + '?account=time');
  await visible('[data-time-open]');
  assert.equal(state.reads, 0);
  await click('[data-time-open]');
  await rows(5);
  await fit('report');
  assert.equal((await page.$$('[data-time-delete]')).length, 3);
  await fill('[data-time-query]', 'documentation');
  await rows(0);
  await click('[data-time-more]');
  await rows(1);
  assert.equal(await page.$('[data-time-delete]'), null);
  await click('[data-time-query]');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await rows(7);
  step = 'stale entry';
  await click('[data-time-entry$="/207"] [data-time-delete]');
  state.logs[6].summary = 'Concurrent change';
  await click(submit);
  await visible(dialog + ' [role=alert]');
  await absent(submit);
  assert.deepEqual(state.mutations, []);
  await click(back);
  await rows(5);
  step = 'log a duration';
  await click(action('log'));
  await fill(duration, '-99h');
  assert.ok(await page.$(submit + ':disabled'));
  await fill(duration, '30m');
  await fill('textarea[name=summary]', 'Pair review');
  await escape();
  await visible('[data-time-discard]');
  await escape();
  await absent('[data-time-discard]');
  assert.equal(await page.$eval('textarea[name=summary]', (el) => el.value), 'Pair review');
  const date = async (value) =>
    page.$eval(
      '[name=spentAt]',
      (input, value) => {
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      value,
    );
  await date('2040-01-01T15:00');
  assert.ok(await page.$(submit + ':disabled'));
  await date('2026-01-15T16:20');
  const timestamp = await page.$eval('[name=spentAt]', (input) =>
    new Date(input.value).toISOString(),
  );
  await fit('log');
  await click(submit + ':enabled');
  await afterSave('timelogCreate');
  assert.deepEqual(state.mutations[0][1], {
    issuableId: 'gid://gitlab/MergeRequest/101',
    timeSpent: '30m',
    summary: 'Pair review',
    spentAt: timestamp,
  });
  step = 'delete only the chosen entry';
  await click('[data-time-entry$="/499"] [data-time-delete]');
  await visible(submit);
  await escape();
  await rows(5);
  assert.equal(state.mutations.length, 1);
  await click('[data-time-entry$="/499"] [data-time-delete]');
  await click(submit);
  await afterSave('timelogDelete');
  assert.deepEqual(state.mutations[1][1], { id: 'gid://gitlab/Timelog/499' });
  await page.setViewport({ width: 320, height: 646 });
  await fit('phone');
  step = 'estimate';
  await click(action('estimate'));
  await fill(duration, '2h');
  await click(submit);
  await afterSave('time_estimate');
  assert.deepEqual(state.mutations[2][1], { duration: '2h' });
  await click(action('log'));
  await fill(duration, '-10m');
  await absent('[name=spentAt]');
  await click(submit);
  await afterSave('add_spent_time');
  assert.deepEqual(state.mutations[3][1], { duration: '-10m' });
  step = 'explicit resets';
  await click(action('resetEstimate'));
  await click(submit);
  await afterSave('reset_time_estimate');
  await click(action('resetSpent'));
  await fill('[name=confirm]', '!42');
  assert.ok(await page.$(submit + ':disabled'));
  await fit('reset');
  await fill('[name=confirm]', '!7');
  await click(submit);
  await afterSave('reset_spent_time');
  await rows(0);
  step = 'permission change';
  state.admin = false;
  await click('[data-time-refresh]');
  await stable();
  assert.equal(await page.$(action('estimate')), null);
  await click(action('log'));
  await fill(duration, '1h');
  state.lost = true;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  await absent(submit);
  assert.equal(state.mutations.length, 7);
  await escape();
  await click('[data-time-discard]');
  await stable();
  state.admin = true;
  state.older = true;
  await click('[data-time-refresh]');
  await stable();
  await visible(action('estimate'));
  assert.equal(await page.$('[data-time-list]'), null);
  await click(action('log'));
  assert.equal(await page.$('[name=spentAt]'), null);
  await fit('legacy');
  await escape();
  await visible(action('log'));
  await escape();
  await absent(dialog);
  step = 'actions menu';
  const [menu, time] = {
    en: ['Actions', 'Time tracking'],
    ru: ['Действия', 'Учёт времени'],
    fr: ['Actions', 'Suivi du temps'],
    'zh-CN': ['操作', '时间跟踪'],
  }[lang];
  await click('header summary::-p-text(' + menu + ')');
  await click('header details[open] ::-p-aria([name="' + time + '"][role="button"])');
  await stable();
  await escape();
  await absent(dialog);
  assert.deepEqual(errors, []);
  assert.equal(state.mutations.length, 7);
  console.log(
    'Time report, pagination, roles, dated log, stale deletion, adjustment, estimates, confirmed reset, lost response and legacy REST passed',
    lang,
  );
} catch (error) {
  console.error(
    step,
    errors,
    state.mutations,
    (await page.evaluate(() => document.body.innerText)).slice(-1000),
  );
  if (shots) await page.screenshot({ path: join(shots, 'time-error.webp') });
  throw error;
} finally {
  await browser.close();
}
