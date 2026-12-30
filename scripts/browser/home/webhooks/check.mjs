import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host } from '../access/push-rules-fixture.mjs';
import { secret, state, handle } from './fixture.mjs';
const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const words = JSON.parse(
  readFileSync(new URL('../../../../src/shared/lib/i18n/locales/' + lang + '.json', import.meta.url)),
);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const outer = 'dialog.resource-dialog[open]';
const dialog = 'dialog.hooks-dialog[open]';
const nav = outer + ' .resource-nav';
const entry = outer + ' [data-webhooks]';
const search = nav + ' input[type=search]';
const name = outer + ' [name=name]';
const field = (key) => dialog + ' [name="' + key + '"]';
const action = (key) => dialog + ' [data-hook-' + key + ']';
const row = (id) => dialog + ' [data-hook-id="' + id + '"]';
const choose = (id, key) => row(id) + ' [data-hook-' + key + ']';
const tab = (id) => dialog + ' [data-hook-tab=' + id + ']';
const failure = (id) => dialog + ' [data-hook-error=' + id + ']';
const confirm = field('hook-confirm');
const accept = field('hook-approve');
const submit = action('submit');
const back = action('back');
const pending = action('discard');
const result = action('result');
const review = action('review');
const listSearch = dialog + ' [data-hooks-search]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const value = (selector) => page.$eval(selector, (node) => node.value);
const press = (name) => page.keyboard.press(name);
const privateValues = async () => {
  const safe = await page.evaluate(
    (secret) =>
      !document.body.innerHTML.includes(secret) &&
      ![...Object.values(localStorage), ...Object.values(sessionStorage), location.href].some((item) =>
        item.includes(secret),
      ),
    secret,
  );
  assert.equal(safe, true, 'private webhook values must stay hidden');
};
const shot = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/webhooks-' + name + '.webp',
      type: 'webp',
      quality: 92,
    });
};
const screen = async (name) => {
  await privateValues();
  await shot(name);
  assert.deepEqual(
    await page.$$eval(
      dialog +
        ',' +
        dialog +
        ' :is(footer,.gh-dialog-body,fieldset,button,.hooks-tools,.hooks-row,.hooks-tabs)',
      (nodes) => nodes.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
    ),
    [],
  );
};
const open = async (group) => {
  await page.goto(base + (group ? '/group/platform' : '/'), { waitUntil: 'domcontentloaded' });
  if (!group) await click('.home-project-row');
  await click(
    group
      ? '.group-workspace button[aria-label="' + words['management.group'] + '"]'
      : 'main header button[aria-haspopup=dialog]',
  );
  await visible(name);
  if (!group) await fill(name, 'Pending change');
  if (page.viewport().width <= 680) await click('.resource-nav-trigger');
  await fill(search, 'webhooks');
  await visible(nav + ' [data-setting-result="webhooks"]');
  await press('Enter');
  await visible(entry + ':focus');
  await press('Enter');
  await visible(listSearch + ':enabled');
};
let step = 'settings search and list filters';
try {
  page.setDefaultTimeout(11500);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('dialog', (modal) => {
    errors.push(modal.type());
    void modal.dismiss();
  });
  await page.setViewport({ width: 1330, height: 875 });
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = { id: 'test', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: 'https://' + host };
      localStorage.setItem('githome.language', lang);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ items: [account], activeId: account.id }),
      );
    },
    host,
    lang,
  );
  await mockProxy(page, '*/git-proxy/*', handle);
  await open(false);
  await visible(row(23));
  assert.deepEqual(state.reads, ['/projects/77/hooks']);
  await screen('project');
  await fill(listSearch, 'review');
  await hidden(row(19));
  await page.focus(listSearch);
  await page.keyboard.down('Control');
  await press('a');
  await page.keyboard.up('Control');
  await press('Backspace');
  await visible(row(19));
  await page.select(action('filter'), 'push_events');
  await hidden(row(23));
  await visible(row(19));
  await page.select(action('filter'), '');
  await visible(row(23));
  step = 'history, filters and guarded resend';
  await click(choose(19, 'history'));
  await visible(action('next') + ':enabled');
  await screen('history');
  await click(action('next'));
  await visible(dialog + ' [data-hook-delivery="257"]');
  await click(action('prev'));
  await visible(dialog + ' [data-hook-delivery="256"]');
  await page.select(action('status'), 'successful');
  await visible(dialog + ' [data-hook-delivery="257"]');
  await page.select(action('status'), 'code');
  await fill(field('status-code'), '504');
  await visible(dialog + ' [data-hook-delivery="256"]');
  assert.deepEqual(state.history.at(-1), { status: '504', page: '1', per_page: '20' });
  await click(action('resend'));
  await visible(submit + ':disabled');
  await screen('resend');
  await click(back);
  await visible(action('resend'));
  assert.equal(state.writes.length, 0);
  await click(action('resend'));
  await click(accept);
  await click(submit);
  await visible(result);
  assert.ok((await page.$eval(result, (el) => el.innerText)).includes('202'));
  assert.deepEqual(state.writes[0], ['POST', '/projects/77/hooks/19/events/256/resend', {}, undefined]);
  step = 'stale destination and dirty navigation';
  await click(choose(19, 'edit'));
  await visible(field('hook-name'));
  await screen('destination');
  await click(tab('events'));
  await click(field('pipeline_events'));
  await page.select(field('branch_filter_strategy'), 'regex');
  await fill(field('push_events_branch_filter'), '^release/');
  await screen('events');
  await click(tab('options'));
  await click(field('log_successful_deliveries'));
  await screen('options');
  await page.evaluate(() => history.back());
  await visible(pending);
  assert.equal(await page.$('dialog.resource-prompt[open]'), null);
  await press('Escape');
  await hidden(pending);
  await click(submit);
  await visible(review);
  await screen('review');
  state.stale = true;
  await click(accept);
  await click(submit);
  await visible(failure('changed'));
  await visible(submit + ':disabled');
  assert.equal(state.writes.length, 1);
  state.stale = false;
  await click(action('refresh'));
  await click(pending);
  await visible(row(19));
  step = 'minimal update and single write';
  await click(choose(19, 'edit'));
  await click(tab('events'));
  await click(field('pipeline_events'));
  await click(submit);
  await click(accept);
  state.pending = Promise.withResolvers();
  await click(submit);
  await visible(back + ':disabled');
  await press('Escape');
  await visible(dialog + '[data-blocking]');
  state.pending.resolve();
  await visible(result);
  assert.deepEqual(state.writes[1], ['PUT', '/projects/77/hooks/19', { pipeline_events: true }, undefined]);
  step = 'typed deletion and lost access';
  await click(choose(23, 'delete'));
  await fill(confirm, 'platform/portal#19');
  await visible(submit + ':disabled');
  await fill(confirm, 'platform/portal#23');
  await visible(submit + ':enabled');
  state.allowed = false;
  await click(submit);
  await visible(failure('denied'));
  assert.equal(state.writes.length, 2);
  state.allowed = true;
  await click(action('refresh'));
  await click(choose(23, 'delete'));
  await fill(confirm, 'platform/portal#23');
  await click(submit);
  await visible(result);
  await hidden(row(23));
  assert.deepEqual(state.writes[2], [
    'DELETE',
    '/projects/77/hooks/23',
    {},
    'Wed, 30 Dec 2026 12:00:00 GMT',
  ]);
  await click(back);
  await hidden(dialog);
  await click(nav + ' [data-section=edit]');
  assert.equal(await value(name), 'Pending change');
  await fill(name, 'Portal');
  await click(outer + ' footer button');
  await hidden(outer);
  step = 'mobile group and secret fields';
  await page.setViewport({ width: 320, height: 670 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await open(true);
  await screen('mobile-group');
  await click(action('add'));
  await fill(field('hook-name'), 'Members');
  await fill(field('url'), 'https://people.example.test/' + secret);
  await click(tab('events'));
  await click(field('push_events'));
  await click(field('member_events'));
  assert.equal(await page.$(field('resource_deploy_token_events')), null);
  await screen('mobile-events');
  await click(tab('options'));
  await fill(field('token'), secret);
  await click(dialog + ' [data-add-key=custom_headers]');
  await fill(field('custom_headers-key-1'), 'X-Notify');
  await fill(field('custom_headers-value-1'), secret);
  await click(submit);
  await visible(review);
  await screen('mobile-review');
  await click(accept);
  await click(submit);
  await visible(result);
  await visible(row(93));
  assert.deepEqual(state.writes[3], [
    'POST',
    '/groups/8/hooks',
    {
      name: 'Members',
      url: 'https://people.example.test/' + secret,
      member_events: true,
      push_events: false,
      enable_ssl_verification: true,
      token: secret,
      custom_headers: [{ key: 'X-Notify', value: secret }],
    },
    undefined,
  ]);
  step = 'explicit group test and uncertain response';
  await click(choose(19, 'test'));
  await visible(action('event') + ':enabled');
  await page.select(action('event'), 'merge_requests_events');
  await screen('mobile-test');
  await click(accept);
  state.unconfirmed = true;
  await click(submit);
  await visible(failure('uncertain'));
  await visible(submit + ':disabled');
  assert.equal(state.writes.length, 5);
  assert.deepEqual(state.writes[4], [
    'POST',
    '/groups/8/hooks/19/test/merge_requests_events',
    {},
    undefined,
  ]);
  await privateValues();
  assert.deepEqual(errors, []);
  console.log('Webhook management passed', lang);
} catch (error) {
  await shot('failure');
  console.error(
    step,
    page.url(),
    state.reads,
    state.writes.map(([method, path]) => [method, path]),
    errors,
    await page.$$eval('dialog[open]', (nodes) => nodes.map((node) => node.innerText.slice(-750))),
  );
  throw error;
} finally {
  state.pending?.resolve();
  await browser.close();
}
