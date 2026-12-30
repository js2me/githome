import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, endpoint, respond, state } from './fixture.mjs';
const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const outer = 'dialog.resource-dialog[open]';
const dialog = 'dialog.status-services[open]';
const entry = outer + ' [data-status-services]';
const field = (key) => dialog + ' [name=' + key + ']';
const button = (key) => dialog + ' [data-status-' + key + ']';
const row = (id) => dialog + ' [data-status-id="' + id + '"]';
const action = (id, key) => row(id) + ' [data-status-' + key + ']';
const submit = dialog + ' button[type=submit]';
const review = field('trust-service');
const name = field('service-name');
const address = field('external_url');
const key = field('shared_secret');
const alert = dialog + ' [role=alert]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const value = (selector) => page.$eval(selector, (el) => el.value);
const theme = (value) =>
  page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value }]);
const safe = async () => {
  const clean = await page.$eval(
    dialog,
    (el) =>
      !/hidden|fixture-only|secret=fake/.test(el.innerText) &&
      !el.querySelector('[name=external_url],[name=shared_secret]'),
  );
  assert.ok(clean, 'Private fields escaped the editor');
};
const screen = async (label) => {
  for (const selector of [
    dialog,
    dialog + ' .gh-dialog-body',
    dialog + ' footer',
  ])
    assert.ok(
      await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth + 1),
      selector,
    );
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path:
        process.env.GITHOME_SCREENSHOTS + '/status-check-' + label + '.webp',
      type: 'webp',
      quality: 92,
    });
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
  if (draft) await fill(outer + ' [name=name]', 'Draft');
  await show('merge');
  await click(entry);
  await visible(button('add'));
};
const add = async () => {
  await click(button('add'));
  await fill(name, 'Audit');
  await page.select(field('status-scope'), 'selected');
  await visible(submit + ':disabled');
  await fill(field('status-filter'), 'RELE');
  await click(field('protected_branch_ids') + '[value="7"]');
  await click(field('status-hmac'));
};
const privateFields = async () => {
  await fill(address, 'http://audit.example.test/hidden');
  await fill(key, 'fixture-only');
  await click(submit);
  await visible(review);
  await safe();
};
const approve = async () => {
  await click(review);
  await click(submit);
};
const { writes } = state;
try {
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('dialog', (modal) => {
    errors.push(modal.type());
    void modal.dismiss();
  });
  page.on('request', (request) => {
    if (new URL(request.url()).hostname.endsWith('example.test'))
      errors.push('external service contacted');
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
  await safe();
  assert.equal(await page.$(action(3, 'edit')), null);
  await screen('list');
  await add();
  await screen('editor');
  await privateFields();
  await visible(submit + ':disabled');
  await click(review);
  await visible(submit + ':disabled');
  await screen('review');
  await click(button('back'));
  assert.equal(await value(key), '');
  assert.equal(await value(address), '');
  await privateFields();
  const url = page.url();
  await page.evaluate(() => history.back());
  await visible(button('discard'));
  assert.equal(page.url(), url);
  assert.equal(await page.$('dialog.resource-prompt[open]'), null);
  await page.keyboard.press('Escape');
  await gone(button('discard'));
  assert.deepEqual(writes, []);
  state.gate = Promise.withResolvers();
  await click(field('allow-http'));
  await approve();
  await visible(button('back') + ':disabled');
  await page.keyboard.press('Escape');
  await visible(dialog + '[data-blocking]');
  state.gate.resolve();
  await visible(row(12));
  state.gate = undefined;
  await safe();
  assert.deepEqual(writes, [
    [
      'POST',
      endpoint,
      {
        name: 'Audit',
        protected_branch_ids: [7],
        keyReceived: true,
        urlReceived: true,
      },
    ],
  ]);
  await click(button('back'));
  await gone(dialog);
  await show('edit');
  assert.equal(await value(outer + ' [name=name]'), 'Draft');
  await fill(outer + ' [name=name]', 'Portal');
  await click(outer + ' footer button');
  await gone(outer);
  console.log(
    '✓ Scoped HMAC check, HTTP acknowledgement, private input clearing, blocked history and parent project draft',
  );
  await theme('dark');
  await open();
  await click(action(1, 'edit'));
  await safe();
  await page.select(field('status-scope'), 'all');
  await click(submit);
  await visible(review);
  await safe();
  state.services[0].external_url = 'https://compliance.example.test/changed';
  await approve();
  await visible(alert);
  await visible(submit + ':disabled');
  assert.equal(writes.length, 1);
  await click(button('refresh'));
  await click(button('discard'));
  await click(action(1, 'edit'));
  await page.select(field('status-scope'), 'all');
  await click(submit);
  await visible(review);
  await screen('all');
  await approve();
  await visible(row(1));
  assert.deepEqual(writes.at(-1), [
    'PUT',
    endpoint + '/1',
    { protected_branch_ids: [] },
  ]);
  await click(action(2, 'edit'));
  await fill(name, 'Quality');
  await click(submit);
  state.ignore = true;
  await approve();
  await visible(alert);
  await visible(submit + ':disabled');
  await safe();
  state.ignore = false;
  await click(button('refresh'));
  await click(button('discard'));
  await click(action(12, 'remove'));
  await fill(field('confirm-status'), 'audit');
  await visible(submit + ':disabled');
  await fill(field('confirm-status'), 'Audit');
  await screen('delete');
  state.level = 30;
  await click(submit);
  await visible(alert);
  assert.equal(writes.length, 3);
  state.level = 40;
  await click(button('refresh'));
  await click(action(12, 'remove'));
  await fill(field('confirm-status'), 'Audit');
  await click(submit);
  await visible(row(1));
  assert.equal(await page.$(row(12)), null);
  assert.deepEqual(writes.at(-1), ['DELETE', endpoint + '/12', {}]);
  console.log(
    '✓ Hidden address changes, sparse PUT, verified readback, permission loss and exact deletion',
  );
  state.services.find((item) => item.id === 1).protected_branches = [
    { id: 4, name: 'main' },
  ];
  state.branchError = true;
  await click(button('refresh'));
  await visible(row(2));
  assert.equal(await page.$(action(1, 'edit')), null);
  await click(action(2, 'edit'));
  assert.ok(
    await page.$(field('status-scope') + ' option[value=selected]:disabled'),
  );
  await click(button('back'));
  state.branchError = false;
  state.available = false;
  await click(button('refresh'));
  await visible(alert);
  assert.equal(await page.$(button('add')), null);
  state.available = true;
  await click(button('back'));
  await gone(dialog);
  await click(outer + ' footer button');
  await gone(outer);
  console.log('✓ Protected branch and subscription gates');
  await page.setViewport({ width: 320, height: 650, hasTouch: true });
  for (const lang of ['ru', 'fr', 'zh-CN', 'en']) {
    await theme(['ru', 'fr'].includes(lang) ? 'dark' : 'light');
    await page.evaluate(
      (lang) => localStorage.setItem('githome.language', lang),
      lang,
    );
    await page.goto(base + '/repository/77');
    await open();
    await screen('list-' + lang);
    await add();
    await screen('editor-' + lang);
    await privateFields();
    await screen('review-' + lang);
    await click(button('back'));
    await click(button('back'));
    await visible(button('discard'));
    await screen('discard-' + lang);
    await click(button('discard'));
    await click(button('back'));
    await gone(dialog);
    await click(outer + ' footer button');
    await gone(outer);
  }
  assert.equal(writes.length, 4);
  assert.deepEqual(errors, []);
  console.log('✓ External checks at 320px in four languages and both themes');
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes.map(([method, path]) => [method, path]),
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) => ({
        title: el.querySelector('h2')?.textContent,
        alert: el.querySelector('[role=alert]')?.textContent,
      })),
    ),
  );
  throw error;
} finally {
  await browser.close();
}
