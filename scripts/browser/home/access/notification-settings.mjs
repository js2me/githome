import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, respond, state } from './notification-settings-fixture.mjs';
const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const entry = '[data-gitlab-email]';
const dialog = 'dialog.gitlab-email[open]';
const field = (key) => dialog + ' [name=' + key + ']';
const group = (key) => dialog + ' [data-mail-group=' + key + ']';
const sel = (key) => dialog + ' [data-mail-' + key + ']';
const submit = dialog + ' button[type=submit]';
const level = field('mail-level');
const notice = dialog + ' .gh-dialog-body > [role=status]';
const alert = dialog + ' .gh-dialog-body > [role=alert]';
const visible = (s) => page.waitForSelector(s, { visible: true });
const gone = (s) => page.waitForSelector(s, { hidden: true });
const click = (s) => page.locator(s).click();
const value = (s) => page.$eval(s, (el) => el.value);
const hasText = (text) =>
  page.waitForFunction(
    (s, t) => document.querySelector(s)?.innerText.includes(t),
    {},
    dialog,
    text,
  );
const noSecrets = async () =>
  assert.doesNotMatch(
    await page.$eval(dialog, (el) => el.outerHTML),
    /hidden@example|secret-token|unknown_key|notification_email/,
  );
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/mail-' + name + '.webp',
      type: 'webp',
      quality: 92,
    });
};
const fits = async () => {
  for (const selector of [
    dialog,
    dialog + ' .gh-dialog-body',
    dialog + ' footer',
  ])
    assert.ok(
      await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth + 1),
      selector,
    );
};
const open = async () => {
  await click(entry);
  await visible(level + ':enabled');
};
const close = async () => {
  await click(sel('close'));
  await gone(dialog);
  await visible(entry + ':focus');
};
const choose = async (key, event) => {
  await visible(field(key) + ':enabled');
  await page.select(field(key), event);
  assert.equal(await value(field(key)), event);
};
const save = async () => {
  await click(submit);
  await visible(notice);
  await visible(submit + ':disabled');
  await noSecrets();
};
const { writes } = state;
const project = '/projects/77/notification_settings';
const team = '/groups/8/notification_settings';
const root = '/groups/4/notification_settings';
try {
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('dialog', (modal) => {
    errors.push(modal.type());
    void modal.dismiss();
  });
  await page.setViewport({ width: 1260, height: 820 });
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://' + host,
    };
    if (!localStorage.getItem('githome.language'))
      localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', respond);
  await page.goto(base);
  await click('.home-project-row');
  await visible(entry);
  assert.deepEqual(state.requests, []);
  await open();
  await hasText('Participate');
  await hasText('from team.');
  assert.deepEqual(state.requests, [project, team, root]);
  assert.equal((await page.$$(level + ' option')).length, 6);
  await screen('inherited');
  await choose('mail-level', 'custom');
  assert.equal(await page.$(group('requests')), null);
  assert.deepEqual(writes, []);
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: 'dark' },
  ]);
  await screen('activate');
  await save();
  await visible(field('approver'));
  assert.deepEqual(writes, [['PUT', project, { level: 'custom' }]]);
  assert.equal(await page.$(field('new_epic')), null);
  assert.equal(await value(field('approver')), '');
  assert.equal(await value(field('push_to_merge_request')), 'false');
  await screen('custom');
  await choose('approver', 'true');
  await visible(level + ':disabled');
  const url = page.url();
  await page.evaluate(() => history.back());
  await visible(sel('discard'));
  assert.equal(page.url(), url);
  await page.keyboard.press('Escape');
  await gone(sel('discard'));
  assert.equal(await value(field('approver')), 'true');
  await click(group('pipelines') + ' summary');
  await choose('failed_pipeline', 'false');
  await choose('service_account_success_pipeline', 'true');
  await click(group('requests') + ' summary');
  await screen('pipelines');
  state.gate = Promise.withResolvers();
  await click(submit);
  await visible(sel('close') + ':disabled');
  await page.keyboard.press('Escape');
  await page.evaluate(() => history.back());
  assert.equal(page.url(), url);
  state.gate.resolve();
  await visible(notice);
  state.gate = undefined;
  assert.deepEqual(writes.at(-1), [
    'PUT',
    project,
    {
      approver: true,
      failed_pipeline: false,
      service_account_success_pipeline: true,
    },
  ]);
  await noSecrets();
  await close();
  console.log(
    '✓ GitLab personal email for Guests, ancestor source, Custom activation, nullable event selection, history and guarded minimal write',
  );
  await open();
  if (!(await page.$(group('requests') + '[open]')))
    await click(group('requests') + ' summary');
  await choose('new_merge_request', 'false');
  await click(sel('reset'));
  assert.equal(await value(field('new_merge_request')), '');
  await choose('mail-level', 'disabled');
  state.projectEvents.new_note = false;
  await click(submit);
  await visible(alert);
  await visible(submit + ':disabled');
  assert.equal(writes.length, 2);
  await click(sel('refresh'));
  await click(sel('discard'));
  await visible(level + ':enabled');
  await choose('mail-level', 'watch');
  state.invalid = true;
  await click(submit);
  await visible(alert);
  await noSecrets();
  assert.equal(await value(level), 'watch');
  state.invalid = false;
  state.ignore = true;
  await choose('mail-level', 'mention');
  await click(submit);
  await visible(alert);
  await visible(submit + ':disabled');
  state.ignore = false;
  await click(sel('close'));
  await click(sel('discard'));
  await gone(dialog);
  state.available = false;
  await click(entry);
  await visible(alert);
  await noSecrets();
  assert.equal(await page.$(submit), null);
  state.available = true;
  await close();
  console.log(
    '✓ GitLab email detects concurrent edits, protects drafts and hides sensitive error details',
  );
  state.root = 'global';
  state.muted = true;
  await page.goto(base + '/group/team%2Fplatform');
  await open();
  await hasText('account preference');
  await hasText('Email delivery is disabled');
  await choose('mail-level', 'custom');
  await save();
  assert.deepEqual(writes.at(-1), ['PUT', team, { level: 'custom' }]);
  assert.equal(await page.$(field('approver')), null);
  await click(group('issues') + ' summary');
  await choose('new_epic', 'true');
  await save();
  assert.deepEqual(writes.at(-1), ['PUT', team, { new_epic: true }]);
  await choose('mail-level', 'global');
  await save();
  assert.deepEqual(writes.at(-1), ['PUT', team, { level: 'global' }]);
  await close();
  console.log(
    '✓ Group-level preferences, muted delivery, EE events and return to inherited defaults',
  );
  state.muted = false;
  await page.setViewport({ width: 320, height: 650, hasTouch: true });
  for (const lang of ['ru', 'fr', 'zh-CN', 'en']) {
    await page.emulateMediaFeatures([
      {
        name: 'prefers-color-scheme',
        value: ['ru', 'fr'].includes(lang) ? 'dark' : 'light',
      },
    ]);
    await page.evaluate(
      (lang) => localStorage.setItem('githome.language', lang),
      lang,
    );
    await page.goto(base + '/repository/77');
    await open();
    await visible(field('approver'));
    await fits();
    await screen('custom-' + lang);
    await click(group('requests') + ' summary');
    await click(group('pipelines') + ' summary');
    await choose('service_account_failed_pipeline', 'true');
    await page.$eval(field('service_account_failed_pipeline'), (el) =>
      el.scrollIntoView({ block: 'center' }),
    );
    await fits();
    await screen('pipelines-' + lang);
    await click(sel('close'));
    await visible(sel('discard'));
    await fits();
    await click(sel('discard'));
    await gone(dialog);
  }
  assert.equal(writes.length, 7);
  assert.ok(
    state.requests.every((path) => [project, team, root].includes(path)),
  );
  assert.deepEqual(errors, []);
  console.log(
    '✓ GitLab email at 320px in four languages without accessing account notification settings',
  );
} catch (error) {
  await screen('failed').catch(() => {});
  console.error(
    page.url(),
    errors,
    writes,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) =>
        el.innerText.slice(-960),
      ),
    ),
  );
  throw error;
} finally {
  await browser.close();
}
