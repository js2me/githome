import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
export async function checkPlanning(key, { host, respond, state }, run) {
  const item = key.slice(0, -1);

  const base = process.env.BASE ?? 'http://localhost:1420';
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  const errors = [];
  const dialog = 'dialog.resource-' + key + '[open]';
  const parent = 'dialog.resource-dialog[open]';
  const nav = parent + ' .resource-nav';
  const search = dialog + ' [name=' + item + '-search]';
  const picker = dialog + ' [name=' + item + '-filter]';
  const field = (name) => dialog + ' [name=' + name + ']';
  const action = (name) => dialog + ' [data-plan-' + name + ']';
  const row = (id, name) =>
    dialog +
    ' [data-' +
    item +
    '-id="' +
    id +
    '"]' +
    (name ? ' [data-' + item + '-' + name + ']' : '');
  const submit = dialog + ' button[type=submit]';
  const visible = (selector) =>
    page.waitForSelector(selector, { visible: true });
  const gone = (selector) => page.waitForSelector(selector, { hidden: true });
  const click = (selector) => page.locator(selector).click();
  const fill = (selector, text) => page.locator(selector).fill(text);
  const press = (key) => page.keyboard.press(key);
  const theme = (value) =>
    page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value }]);
  const screenshot = async (label) => {
    if (process.env.GITHOME_SCREENSHOTS)
      await page.screenshot({
        path:
          process.env.GITHOME_SCREENSHOTS + '/' + key + '-' + label + '.webp',
        type: 'webp',
        quality: 92,
      });
    for (const selector of [
      dialog,
      dialog + ' .gh-dialog-body',
      dialog + ' footer',
    ])
      assert.ok(
        await page.$eval(
          selector,
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
        selector,
      );
  };
  const open = async (group = false, dirty = false) => {
    await page.goto(base + (group ? '/group/platform' : '/repository/77'));
    await click(
      group
        ? '.group-workspace button[aria-label="Manage group"]'
        : 'main header button[aria-haspopup=dialog]:not([data-badge-summary] button)',
    );
    if (page.viewport().width <= 680)
      await click(nav + ' .resource-nav-trigger');
    if (dirty) await fill(parent + ' [name=name]', 'Unsaved project');
    await fill(nav + ' input[type=search]', key);
    await visible(nav + ' [data-setting-result=' + key + ']');
    await press('Enter');
    await visible(parent + ' [data-manage-' + key + ']:focus');
    await click(parent + ' [data-manage-' + key + ']');
    await visible(search);
  };
  const ready = async () => {
    await visible(search + ':enabled');
    await visible(dialog + ' footer [role=status]');
  };
  const assertWrite = (method, path, body) =>
    assert.deepEqual(state.writes.at(-1), [method, path, body]);
  try {
    page.setDefaultTimeout(9000);
    page.on('pageerror', (error) => errors.push(error.stack));
    page.on('dialog', (modal) => {
      errors.push(modal.type());
      void modal.dismiss();
    });
    await page.setViewport({ width: 1150, height: 790 });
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
    await run({
      page,
      errors,
      dialog,
      parent,
      search,
      picker,
      field,
      action,
      row,
      submit,
      visible,
      gone,
      click,
      fill,
      press,
      theme,
      screenshot,
      open,
      ready,
      assertWrite,
    });
  } catch (error) {
    console.error(
      page.url(),
      errors,
      state.writes,
      await page.evaluate(() =>
        [...document.querySelectorAll('dialog[open]')].map((el) => ({
          title: el.querySelector('h2')?.textContent,
          focus: document.activeElement?.outerHTML?.slice(0, 150),
          body: el.querySelector('.gh-dialog-body')?.textContent?.slice(0, 500),
          alert: el.querySelector('[role=alert]')?.textContent,
        })),
      ),
    );
    await screenshot('failed').catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}
