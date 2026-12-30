import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, respond, state } from './fixture.mjs';
const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const dialog = 'dialog.resource-dialog[open]';
const nav = dialog + ' .resource-nav';
const search = nav + ' input[type=search]';
const trigger = nav + ' .resource-nav-trigger';
const body = dialog + ' .resource-body';
const section = (key) => nav + ' [data-section=' + key + ']';
const result = (key) => nav + ' [data-setting-result="' + key + '"]';
const action = (key) => body + ' [data-action=' + key + ']';
const field = (key) => body + ' [name=' + key + ']';
const pending = dialog + ' [data-unsaved-settings]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const value = (selector) => page.$eval(selector, (node) => node.value);
const press = (key) => page.keyboard.press(key);
const theme = (value) =>
  page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value }]);
const screenshot = async (label) => {
  for (const selector of [
    dialog,
    nav,
    body,
    dialog + ' footer',
    nav + ' .resource-nav-list',
  ]) {
    assert.ok(
      await page.$eval(
        selector,
        (node) => node.scrollWidth <= node.clientWidth + 1,
      ),
      selector,
    );
  }
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/settings-' + label + '.webp',
      type: 'webp',
      quality: 92,
    });
};
const open = async (group = false) => {
  await page.goto(base + (group ? '/group/platform' : '/repository/77'));
  await click(
    group
      ? '.group-workspace button[aria-label="Manage group"]'
      : 'main header button[aria-haspopup=dialog]',
  );
  await visible(field('name'));
};
const show = async () => {
  if (page.viewport().width <= 680) await click(trigger);
  await visible(search);
};
const find = async (query, id) => {
  await show();
  await fill(search, query);
  await visible(result(id));
};
const enter = async (query, id, target) => {
  await find(query, id);
  await press('Enter');
  await visible(target + ':focus');
};
const close = async () => {
  await click(dialog + ' footer button');
  await gone(dialog);
};
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('dialog', (modal) => {
    errors.push(modal.type());
    void modal.dismiss();
  });
  await page.setViewport({ width: 1250, height: 820 });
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
  await open();
  await visible(section('danger'));
  await screenshot('project');
  await fill(field('name'), 'private-draft');
  await visible(section('edit') + ' [data-unsaved]');
  await fill(search, 'private-draft');
  await visible(nav + ' [role=status]');
  await press('Enter');
  assert.deepEqual(state.writes, []);
  await press('Escape');
  await visible(search + ':focus');
  assert.equal(await value(search), '');
  await enter(
    'GitLab Pages',
    'pages_access_level',
    field('pages_access_level'),
  );
  await page.select(field('pages_access_level'), 'disabled');
  await visible(section('access') + ' [data-unsaved]');
  await visible(pending);
  assert.equal((await page.$$(nav + ' [data-unsaved]')).length, 2);
  await screenshot('pending');
  await find('merge', 'merge_method');
  await press('ArrowDown');
  await visible(nav + ' [data-section]:focus');
  await screenshot('search');
  await press('End');
  await press('Home');
  await visible(search + ':focus');
  await press('Escape');
  await enter('ci_config_path', 'ci_config_path', field('ci_config_path'));
  await enter(
    'external status checks',
    'status-services',
    body + ' [data-status-services]',
  );
  await enter('push rules', 'pushRules', body + ' [data-push-rules]');
  await enter('delete', 'delete', action('delete'));
  assert.equal(await page.$(dialog + ' footer button[type=submit]'), null);
  await screenshot('danger');
  await click(section('edit'));
  assert.equal(await value(field('name')), 'private-draft');
  await fill(field('name'), 'Portal');
  await gone(section('edit') + ' [data-unsaved]');
  await enter(
    'pages_access_level',
    'pages_access_level',
    field('pages_access_level'),
  );
  assert.equal(await value(field('pages_access_level')), 'disabled');
  await page.select(field('pages_access_level'), 'private');
  await gone(pending);
  await close();
  assert.deepEqual(state.writes, []);
  console.log(
    '✓ Localized setting search, keyboard controls, safe focus, nested sections and retained project drafts',
  );
  await theme('dark');
  state.canDelete = false;
  await open(true);
  await screenshot('group');
  await fill(search, 'deletion');
  await visible(nav + ' [role=status]');
  assert.equal(await page.$(result('delete')), null);
  await press('Escape');
  await enter(
    'two-factor',
    'require_two_factor_authentication',
    field('require_two_factor_authentication'),
  );
  await enter('create subgroup', 'createGroup', action('createGroup'));
  await click(action('createGroup'));
  await fill(field('name') + ':enabled', 'Test subgroup');
  await find('default_branch', 'default_branch');
  await press('Enter');
  await visible('dialog.resource-prompt[open]');
  await press('Escape');
  await gone('dialog.resource-prompt[open]');
  assert.equal(await value(field('name') + ':enabled'), 'Test subgroup');
  await find('default_branch', 'default_branch');
  await press('Enter');
  await click('dialog.resource-prompt[open] button.gh-btn-danger');
  await visible(field('default_branch') + ':focus');
  await close();
  state.canDelete = true;
  console.log(
    '✓ Group permissions, create form discard guard and focus after confirmation',
  );
  for (const [lang, query] of [
    ['en', 'delete'],
    ['ru', 'удаление'],
    ['fr', 'suppression'],
    ['zh-CN', '删除'],
  ]) {
    await page.setViewport({ width: 320, height: 650, hasTouch: true });
    await theme(['fr', 'ru'].includes(lang) ? 'dark' : 'light');
    await page.evaluate(
      (lang) => localStorage.setItem('githome.language', lang),
      lang,
    );
    await open();
    await visible(trigger);
    await click(trigger);
    await visible(search);
    await screenshot('menu-' + lang);
    await fill(search, query);
    await visible(result('delete'));
    await press('Escape');
    await visible(section('danger'));
    await press('Escape');
    await gone(search);
    await visible(trigger + ':focus');
    await enter(query, 'delete', action('delete'));
    await screenshot('danger-' + lang);
    await enter('name', 'name', field('name'));
    await fill(field('name'), 'Draft portal');
    await visible(pending);
    await screenshot('draft-' + lang);
    await fill(field('name'), 'Portal');
    await gone(pending);
    await close();
  }
  assert.deepEqual(state.writes, []);
  assert.deepEqual(errors, []);
  console.log(
    '✓ Project settings at 320px across four languages and both themes, without writes',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    state.writes,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) => ({
        title: el.querySelector('h2')?.textContent,
        active: el.querySelector('[aria-current]')?.textContent,
        focus: document.activeElement?.tagName,
        results: [...el.querySelectorAll('[data-setting-result]')].map(
          (item) => item.dataset.settingResult,
        ),
      })),
    ),
  );
  await screenshot('failed').catch(() => {});
  throw error;
} finally {
  await browser.close();
}
