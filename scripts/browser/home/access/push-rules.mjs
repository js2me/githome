import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, respond, state } from './push-rules-fixture.mjs';
const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const outer = 'dialog.resource-dialog[open]';
const dialog = 'dialog.push-rules[open]';
const entry = outer + ' [data-push-rules]';
const field = (key) => dialog + ' [name=' + key + ']';
const tab = (key) => dialog + ' [data-push-tab=' + key + ']';
const sel = (key) => dialog + ' [data-push-' + key + ']';
const submit = dialog + ' button[type=submit]';
const review = dialog + ' .resource-policy-row';
const signed = field('reject_unsigned_commits');
const pattern = field('commit_message_regex');
const size = field('max_file_size');
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const value = (selector) => page.$eval(selector, (el) => el.value);
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/push-' + name + '.webp',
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
const show = async (section) => {
  if (
    await page.$eval(
      '.resource-nav-trigger',
      (el) => !!el.getClientRects().length,
    )
  )
    await click('.resource-nav-trigger');
  await click(outer + ' [data-section=' + section + ']');
};
const open = async (draft = false) => {
  await click('main header button[aria-haspopup=dialog]');
  await visible(outer + ' [name=name]');
  if (draft) await fill(outer + ' [name=name]', 'Draft portal');
  await show('actions');
  await click(entry);
  await visible(pattern);
};
const save = async () => {
  await click(submit);
  await visible(review);
  await click(submit);
  await gone(review);
  await visible(dialog + ' [role=status]');
};
const close = async () => {
  await click(sel('back'));
  await gone(dialog);
  await click(outer + ' footer button');
  await gone(outer);
};
const { writes } = state;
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
  await open(true);
  await visible(signed + ':checked');
  await screen('editor');
  await fill(pattern, '^fix: ');
  await click(tab('users'));
  await click(field('member_check'));
  await click(tab('repository'));
  await fill(size, '1.2');
  await visible(size + '[aria-invalid=true]');
  await visible(submit + ':disabled');
  await fill(size, '0');
  await fill(field('branch_name_regex'), '^fix/');
  await screen('repository');
  const url = page.url();
  await page.evaluate(() => history.back());
  await visible(sel('discard'));
  assert.equal(page.url(), url);
  assert.equal(await page.$('dialog.resource-prompt[open]'), null);
  await page.keyboard.press('Escape');
  await gone(sel('discard'));
  await click(submit);
  await visible(review);
  assert.equal((await page.$$(review)).length, 4);
  await screen('review');
  state.project.max_file_size = 12;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  await visible(submit + ':disabled');
  assert.equal(await value(size), '0');
  assert.deepEqual(writes, []);
  await click(sel('refresh'));
  await click(sel('discard'));
  await visible(size + ':enabled');
  assert.equal(await value(size), '12');
  await click(tab('commits'));
  await click(signed);
  await fill(pattern, '^fix: ');
  state.gate = Promise.withResolvers();
  await click(submit);
  await visible(review);
  await click(submit);
  await visible(sel('back') + ':disabled');
  await page.keyboard.press('Escape');
  await visible(dialog + '[data-blocking]');
  state.gate.resolve();
  await visible(dialog + ' [role=status]');
  state.gate = undefined;
  assert.deepEqual(writes, [
    [
      'PUT',
      '/projects/77/push_rule',
      { commit_message_regex: '^fix: ', reject_unsigned_commits: false },
      undefined,
    ],
  ]);
  await click(sel('back'));
  await gone(dialog);
  await show('edit');
  assert.equal(await value(outer + ' [name=name]'), 'Draft portal');
  await fill(outer + ' [name=name]', 'Portal');
  await click(outer + ' footer button');
  await gone(outer);
  console.log(
    '✓ Push rules across tabs, size validation, history, concurrent edit, write guard, minimal update and parent draft',
  );
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: 'dark' },
  ]);
  await open();
  await fill(pattern, '(?=invalid)');
  state.invalid = true;
  await click(submit);
  await visible(review);
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.equal(await value(pattern), '(?=invalid)');
  state.invalid = false;
  state.ignore = true;
  await fill(pattern, '^ignored');
  assert.ok(await page.$(pattern + ':focus'));
  await click(submit);
  await visible(review);
  await click(submit);
  await visible(dialog + ' [role=alert]');
  await visible(submit + ':disabled');
  state.ignore = false;
  await click(sel('refresh'));
  await click(sel('discard'));
  await visible(pattern + ':enabled');
  await click(sel('remove'));
  await fill(field('confirm-push'), 'portal');
  await visible(submit + ':disabled');
  await fill(field('confirm-push'), 'platform/portal');
  await screen('delete');
  state.level = 30;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.equal(writes.length, 3);
  state.level = 40;
  await click(sel('refresh'));
  await click(sel('remove'));
  await fill(field('confirm-push'), 'platform/portal');
  await click(submit);
  await visible(dialog + ' select[name=reject_unsigned_commits]');
  assert.deepEqual(writes.at(-1), [
    'DELETE',
    '/projects/77/push_rule',
    {},
    undefined,
  ]);
  state.available = false;
  await click(sel('refresh'));
  await visible(dialog + ' [role=alert]');
  assert.equal(await page.$(submit), null);
  state.available = true;
  await close();
  console.log(
    '✓ Rejected regex, unconfirmed save, permission loss, plan gate and exact project deletion',
  );
  await page.goto(base + '/group/platform');
  await click('.group-workspace button[aria-label="Manage group"]');
  await click(entry);
  await visible(signed);
  assert.equal(await value(signed), '');
  await page.select(signed, 'false');
  await click(tab('users'));
  await page.select(field('commit_committer_check'), 'true');
  await click(tab('commits'));
  assert.equal(await value(signed), 'false');
  await screen('group');
  await save();
  assert.deepEqual(writes.at(-1), [
    'POST',
    '/groups/8/push_rule',
    { reject_unsigned_commits: false, commit_committer_check: true },
    undefined,
  ]);
  await click(sel('remove'));
  await fill(field('confirm-push'), 'platform');
  await click(submit);
  await visible(dialog + ' select[name=reject_unsigned_commits]');
  assert.deepEqual(writes.at(-1), [
    'DELETE',
    '/groups/8/push_rule',
    {},
    'Wed, 30 Dec 2026 12:00:00 GMT',
  ]);
  await close();
  console.log(
    '✓ Maintainer-only group template, server defaults, explicit opt-out and conditional deletion',
  );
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
    await fits();
    await screen('editor-' + lang);
    await page.select(signed, 'true');
    await click(tab('repository'));
    await fill(size, '20');
    await fits();
    assert.ok(
      await page.$eval(tab('repository'), (el) => {
        const body = el.closest('.gh-dialog-body').getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        return rect.top >= body.top && rect.bottom <= body.bottom;
      }),
    );
    await screen('repository-' + lang);
    await click(submit);
    await visible(review);
    await fits();
    await screen('review-' + lang);
    await click(sel('back'));
    await click(sel('back'));
    await visible(sel('discard'));
    await fits();
    await click(sel('discard'));
    await gone(dialog);
    await click(outer + ' footer button');
    await gone(outer);
  }
  assert.equal(writes.length, 6);
  assert.deepEqual(errors, []);
  console.log('✓ Push rules on a 320px screen in four languages');
} catch (error) {
  await screen('failed').catch(() => {});
  console.error(
    page.url(),
    errors,
    writes,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) =>
        el.innerText.slice(-940),
      ),
    ),
  );
  throw error;
} finally {
  await browser.close();
}
