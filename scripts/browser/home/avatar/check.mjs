import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { fixture, initial, replacement } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const dialog = 'dialog.resource-dialog[open]';
const prompt = 'dialog.resource-prompt[open]';
const ok = prompt + ' footer button:last-child';
const panel = dialog + ' [data-resource-avatar]';
const input = panel + ' input[type=file]';
const remove = panel + ' [data-avatar-remove]';
const save = dialog + ' [type=submit]';
const error = dialog + ' footer [role=alert]';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const escape = async () => {
  await page.keyboard.press('Escape');
  await gone(prompt);
};
const open = async () => {
  await click('main header button[aria-haspopup=dialog]');
  await visible(dialog + ' input[name=name]');
};
const show = async (section) => {
  if (await page.$eval('.resource-nav-trigger', (node) => !!node.getClientRects().length))
    await click('.resource-nav-trigger');
  await click(dialog + ' [data-section=' + section + ']');
};
const picture = (selector, width) =>
  page.waitForFunction(
    (selector, width) => document.querySelector(selector)?.naturalWidth === width,
    {},
    selector,
    width,
  );
const choose = async (bytes, action = 'change', amount = 1) => {
  await page.$eval(
    input,
    (element, data, action, amount) => {
      const file = new File(
        [Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))],
        'logo.png',
        { type: 'image/png' },
      );
      const dt = new DataTransfer();
      for (let n = 0; n < amount; n++) dt.items.add(file);
      if (action === 'drop') {
        element
          .closest('[data-resource-avatar]')
          .dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dt }));
        return;
      }
      if (action === 'paste') {
        document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt }));
        return;
      }
      element.files = dt.files;
      element.dispatchEvent(new Event('change', { bubbles: true }));
    },
    bytes.toString('base64'),
    action,
    amount,
  );
};
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/avatar-' + name + '.webp',
      type: 'webp',
      quality: 90,
    });
};
let step = 'open';
let state;
try {
  page.setDefaultTimeout(22000);
  state = await fixture(page);
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(base + '/repository/77');
  await open();
  await page.locator(dialog + ' input[name=name]').fill('Unsaved title');
  await show('avatar');
  await visible(panel + ' [aria-describedby]');
  step = 'validate';
  await choose(Buffer.from('<svg width="48"></svg>'));
  await visible(error);
  assert.equal(await page.$(save), null);
  await choose(Buffer.alloc(200 * 1024 + 1));
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.innerText.includes('200'),
    {},
    error,
  );
  await choose(initial, 'drop', 2);
  await page.waitForFunction(
    (selector) => {
      const message = document.querySelector(selector)?.innerText;
      return message && !message.includes('200');
    },
    {},
    error,
  );
  await choose(initial, 'paste');
  await visible(save);
  await picture(panel + ' figure:last-child img', 128);
  await click('[data-avatar-reset]');
  await gone(save);
  await choose(initial, 'drop');
  await visible(save);
  await picture(panel + ' figure:last-child img', 128);
  await screen('upload');
  step = 'keep selected file on cancel';
  await show('edit');
  await visible(prompt);
  await escape();
  await visible(save);
  await page.keyboard.press('Escape');
  await visible(prompt);
  await escape();
  assert.deepEqual(state.writes, []);
  step = 'upload';
  await click(save);
  await visible(remove);
  await picture('main header img[title=Portal]', 128);
  await show('edit');
  assert.equal(await page.$eval(dialog + ' input[name=name]', (el) => el.value), 'Unsaved title');
  await show('avatar');
  await visible(remove);
  step = 'replace';
  await choose(replacement);
  await visible(save);
  await picture(panel + ' figure:last-child img', 64);
  await screen('replace');
  await click(save);
  await visible(prompt);
  assert.ok((await page.$eval(prompt, (el) => el.innerText)).includes('logo.png'));
  await escape();
  assert.equal(state.writes.length, 1);
  state.next = replacement;
  await click(save);
  await click(ok);
  await visible(remove);
  await picture('main header img[title=Portal]', 64);
  await picture(panel + ' figure img', 64);
  step = 'stale content';
  state.project = initial;
  await click(remove);
  await click(ok);
  await visible(error);
  assert.equal(state.writes.length, 2);
  await click('[data-avatar-refresh]');
  await picture(panel + ' figure img', 128);
  step = 'lost access';
  state.editable = false;
  await click(remove);
  await click(ok);
  await visible(error);
  assert.equal(state.writes.length, 2);
  state.editable = true;
  state.next = null;
  step = 'remove';
  await click(remove);
  await visible(prompt);
  await escape();
  assert.equal(state.writes.length, 2);
  await click(remove);
  await click(ok);
  await gone(remove);
  await visible(panel + ' [role=status]');
  await page.waitForSelector('main header img[title=Portal][src^="data:"]');
  await click(dialog + ' footer button');
  await click(ok);
  await gone(dialog);
  step = 'groups';
  await page.setViewport({ width: 320, height: 640 });
  await page.goto(base);
  await click('[data-home-view=groups]');
  await picture('.home-group-avatar img', 128);
  await page.goto(base + '/group/team');
  await picture('.group-workspace-icon img', 128);
  await open();
  await show('avatar');
  await visible(remove);
  await choose(replacement);
  await visible(save);
  await picture(panel + ' figure:last-child img', 64);
  await screen('group-mobile');
  assert.ok(
    await page.$eval(
      dialog,
      (el) =>
        [el, el.querySelector('.resource-body')].every(
          (box) => box.clientWidth === box.scrollWidth,
        ) && el.querySelector('footer').getBoundingClientRect().bottom <= innerHeight,
    ),
  );
  state.next = replacement;
  await click(save);
  await click(ok);
  await visible(remove);
  await picture('.group-workspace-icon img', 64);
  state.next = null;
  await click(remove);
  await visible(prompt);
  await screen('remove-mobile');
  await click(ok);
  await gone(remove);
  await visible('.group-workspace-icon svg');
  step = 'unverified';
  state.next = initial;
  state.verify = false;
  await choose(initial);
  await click(save);
  await visible(panel + ' [role=alert]');
  await gone(save);
  await visible('[data-avatar-refresh]');
  await click(dialog + ' footer button');
  await gone(dialog);
  state.editable = false;
  await openRestricted();
  assert.equal(await page.$('[data-section=avatar]'), null);
  assert.deepEqual(state.writes, [
    ['PUT', '/projects/77'],
    ['PUT', '/projects/77'],
    ['PUT', '/projects/77'],
    ['PUT', '/groups/8'],
    ['PUT', '/groups/8'],
    ['PUT', '/groups/8'],
  ]);
  assert.deepEqual(state.errors, []);
  console.log(
    'PASS project and group avatars · validate, preview, preserve drafts, upload, replace, stale checks, remove, verify, mobile',
  );
} catch (error) {
  console.error(
    step,
    state?.errors,
    state?.writes,
    await page.evaluate(
      () =>
        document.querySelector('dialog[open]')?.innerText ?? document.body.innerText.slice(0, 500),
    ),
  );
  await screen('failed');
  throw error;
} finally {
  await browser.close();
}
async function openRestricted() {
  await click('main header button[aria-haspopup=dialog]');
  await visible(dialog + ' .resource-nav-trigger');
}
