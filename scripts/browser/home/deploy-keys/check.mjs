import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, project, respond, state, endpoint, date, wire } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const { writes } = state;
const path = project.path_with_namespace;
const parent = 'dialog.resource-dialog[open]';
const dialog = 'dialog[data-deploy-dialog][open]';
const field = (name) => dialog + ' [name=key-' + name + ']';
const button = (key) => dialog + ' [data-key-' + key + ']';
const row = (id) => dialog + ' [data-deploy-id="' + id + '"]';
const action = (id, key) => row(id) + ' [data-key-' + key + ']';
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const value = (selector) => page.$eval(selector, (el) => el.value);
const text = (selector) => page.$eval(selector, (el) => el.innerText);
const escape = () => page.keyboard.press('Escape');
const theme = (value) => page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value }]);
const submit = button('submit'),
  back = button('back'),
  name = field('name'),
  key = field('public'),
  confirm = field('confirm'),
  review = button('summary'),
  filter = dialog + ' [data-keys-filter]';
const snapshot = async (label) => {
  for (const selector of [dialog, dialog + ' .gh-dialog-body', dialog + ' footer']) {
    assert.ok(
      await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth + 1),
      label + ' ' + selector,
    );
  }
  assert.doesNotMatch(await text(dialog), /fixture-comment|fixture-private-detail|PRIVATE KEY/);
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/deploy-' + label + '.webp',
      type: 'webp',
      quality: 91,
    });
};
async function open(draft = false) {
  await page.goto(base + '/repository/77');
  await click('main header button[aria-haspopup=dialog]');
  await visible(parent + ' [name=name]');
  if (draft) await fill(parent + ' [name=name]', 'Draft portal');
  if (page.viewport().width <= 680) await click('.resource-nav-trigger');
  await fill(parent + ' .resource-nav input[type=search]', 'deploy keys');
  await visible(parent + ' [data-setting-result="deployKeys"]');
  await page.keyboard.press('Enter');
  await visible(parent + ' [data-deploy-keys]:focus');
  await click(parent + ' [data-deploy-keys]');
  await visible(row(3));
}
async function close(draft = false) {
  await click(back);
  await gone(dialog);
  if (draft) {
    await click(parent + ' [data-section=edit]');
    assert.equal(await value(parent + ' [name=name]'), 'Draft portal');
    await fill(parent + ' [name=name]', 'Portal');
  }
  await click(parent + ' footer button');
  await gone(parent);
}
const setDate = async (value) =>
  page.$eval(
    field('expires'),
    (input, value) => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return new Date(input.value).toISOString();
    },
    value,
  );
const write = async () => {
  await click(action(2, 'edit'));
  await click(field('push'));
  await click(submit);
  await visible(confirm);
};
try {
  page.setDefaultTimeout(13000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('dialog', (modal) => {
    errors.push(modal.type());
    void modal.dismiss();
  });
  page.on('request', (request) => {
    if (/PRIVATE KEY|fixture-comment/.test(request.postData() ?? ''))
      errors.push('Unexpected content in request');
  });
  await page.setViewport({ width: 1260, height: 820 });
  await theme('light');
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://' + host,
    };
    if (!localStorage.getItem('githome.language')) localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', respond);
  await open(true);
  await snapshot('list');
  assert.match(await text(row(1)), /release\/\*/);
  await fill(filter, 'CACHE');
  await gone(row(3));
  await visible(row(2));
  await page.focus(filter);
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await visible(row(3));
  await page.select(dialog + ' [data-keys-access]', 'expired');
  await gone(row(2));
  await click(action(3, 'edit'));
  await visible(field('push') + ':disabled');
  await click(back);
  await page.select(dialog + ' [data-keys-access]', 'all');
  await click(button('add'));
  await fill(name, 'Builder');
  await page.$eval(key, (el) => {
    const clip = new DataTransfer();
    clip.setData('text/plain', '-----BEGIN OPENSSH PRIVATE KEY-----');
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: clip, bubbles: true, cancelable: true }),
    );
  });
  await visible(key + '[aria-invalid=true]');
  assert.equal(await value(key), '');
  await visible(submit + ':disabled');
  await fill(key, wire(1).key);
  await click(submit);
  await visible(button('error'));
  await fill(key, wire(5).key);
  assert.equal(await value(name), 'Builder');
  assert.equal(await value(key), wire(5).key);
  await setDate('2000-02-14T10:00');
  await visible(submit + ':disabled');
  const expires_at = await setDate('2099-02-14T10:00');
  await snapshot('editor');
  await click(submit);
  await visible(review);
  assert.ok((await text(review)).includes(wire(5).fingerprint_sha256));
  await snapshot('review');
  await escape();
  await visible(name);
  assert.equal(await value(key), wire(5).key.split(' ').slice(0, 2).join(' '));
  await escape();
  await visible(button('discard'));
  await escape();
  await gone(button('discard'));
  await visible(name);
  assert.equal(await value(name), 'Builder');
  assert.equal(writes.length, 0);
  await click(submit);
  await visible(review);
  state.gate = Promise.withResolvers();
  await click(submit);
  await visible(back + ':disabled');
  await escape();
  await visible(dialog + '[data-blocking]');
  state.gate.resolve();
  await visible(row(5));
  state.gate = undefined;
  assert.deepEqual(writes, [
    [
      'POST',
      endpoint,
      {
        key: wire(5).key.split(' ').slice(0, 2).join(' '),
        title: 'Builder',
        expires_at,
        can_push: false,
      },
      undefined,
    ],
  ]);
  await close(true);
  console.log(
    '✓ Paged deploy keys, protected branches, expired keys, public-only input, UTC expiry, Escape and parent drafts',
  );

  await theme('dark');
  await open();
  await write();
  await fill(confirm, 'platform/Portal');
  await visible(submit + ':disabled');
  await fill(confirm, path);
  await snapshot('write');
  state.admin = false;
  await click(submit);
  await visible(button('error'));
  assert.equal(await page.$(submit), null);
  assert.equal(writes.length, 1);
  state.admin = true;
  await click(back);
  await click(button('discard'));
  await write();
  await fill(confirm, path);
  await click(submit);
  await visible(row(2) + ' [data-write]');
  assert.deepEqual(writes.at(-1), ['PUT', endpoint + '/2', { can_push: true }, undefined]);
  state.ignoreTitle = true;
  await click(action(1, 'edit'));
  await fill(name, 'Shared');
  await click(submit);
  await visible(review);
  await click(submit);
  await visible(dialog + ' [data-key-notice="deployKeys.partial"]');
  assert.match(await text(row(1)), /Release pipeline/);
  assert.deepEqual(writes.at(-1), ['PUT', endpoint + '/1', { title: 'Shared' }, undefined]);
  state.ignoreTitle = false;
  await click(button('enable'));
  await fill(field('source'), 'https://other.example.test/team/tools');
  await click(submit);
  await visible(button('error'));
  await fill(field('source'), 'platform/tools');
  await click(submit);
  await visible(action(8, 'select'));
  assert.equal(await page.$(row(1)), null);
  assert.equal(await page.$(row(3)), null);
  await snapshot('source');
  await click(action(8, 'select'));
  await visible(review);
  assert.equal(await page.$(review + ' [data-write]'), null);
  await click(submit);
  await visible(row(8) + '[data-recent]');
  assert.equal(await page.$(row(8) + ' [data-write]'), null);
  assert.deepEqual(writes.at(-1), ['POST', endpoint + '/8/enable', {}, undefined]);
  console.log(
    '✓ Permission loss, explicit push grant, sparse PUT, shared key readback, reuse with read access',
  );
  await click(action(1, 'remove'));
  await visible(submit + ':disabled');
  await fill(confirm, path);
  await snapshot('remove');
  state.branches.push('staging');
  await click(submit);
  await visible(button('error'));
  assert.equal(writes.length, 4);
  await click(back);
  await click(button('discard'));
  await click(action(8, 'remove'));
  await fill(confirm, path);
  state.failed = true;
  await click(submit);
  await visible(button('error'));
  assert.equal(await page.$(submit), null);
  assert.equal(writes.length, 5);
  await snapshot('error');
  state.failed = false;
  await click(back);
  await click(button('discard'));
  await click(action(8, 'remove'));
  await fill(confirm, path);
  await click(submit);
  await visible(row(1));
  assert.equal(await page.$(row(8)), null);
  assert.equal(writes.length, 6);
  assert.deepEqual(writes.at(-1), ['DELETE', endpoint + '/8', {}, date]);
  await close();
  console.log(
    '✓ Changed branch rules, uncertain result without replay, conditional revoke and readback',
  );
  for (const lang of ['ru', 'fr', 'zh-CN', 'en']) {
    await page.setViewport({ width: 320, height: 650, hasTouch: true });
    await theme(['ru', 'fr'].includes(lang) ? 'dark' : 'light');
    await page.evaluate((lang) => localStorage.setItem('githome.language', lang), lang);
    await open();
    await snapshot('list-' + lang);
    await click(button('add'));
    await fill(name, 'Runner');
    await fill(key, wire(9).key);
    await click(field('push'));
    await snapshot('editor-' + lang);
    await click(submit);
    await visible(confirm);
    await snapshot('write-' + lang);
    await click(back);
    await click(back);
    await visible(button('discard'));
    await snapshot('discard-' + lang);
    await click(button('discard'));
    await close();
  }
  assert.equal(writes.length, 6);
  assert.deepEqual(errors, []);
  console.log('✓ Deploy keys at 320px in four languages and both themes');
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes.map(([method, path]) => [method, path]),
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) => ({
        title: el.querySelector('h2')?.textContent,
        error: el.querySelector('[role=alert]')?.textContent,
        focus: document.activeElement?.tagName,
      })),
    ),
  );
  await snapshot('failed').catch(() => {});
  throw error;
} finally {
  state.gate?.resolve();
  await browser.close();
}
