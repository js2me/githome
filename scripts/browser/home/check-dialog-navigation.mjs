import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
const writes = [];
const deletion = Promise.withResolvers();
const project = {
  id: 77,
  name: 'Demo',
  path: 'demo',
  path_with_namespace: 'team/demo',
  default_branch: 'main',
  description: '',
  visibility: 'private',
  web_url: 'https://git.example.org/team/demo',
};
const group = { id: 8, name: 'Team', path: 'team', full_path: 'team', visibility: 'private' };
const resource = 'dialog.resource-dialog[open]';
const discard = 'dialog.resource-prompt[open] .gh-btn-danger';
const mr = 'dialog.mr-management[open]';
const discardMR = mr + ' footer button.gh-btn-danger';
const title = mr + ' [name=title]';
const editing = () =>
  page.waitForFunction(
    (form, prompt) => !!document.querySelector(form) && !document.querySelector(prompt),
    {},
    title,
    discardMR,
  );
const name = resource + ' [name=name]:enabled';
const manage = 'main header button[aria-label="Manage project"]';
const create = 'main button[aria-label="New merge request"]';
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const value = (selector) => page.$eval(selector, (element) => element.value);
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
// Escape removes [open] immediately, before the native close event releases
// the pending confirmation. Wait for the dialog to unmount before navigation.
const dismissed = () =>
  page.waitForFunction(() => !document.querySelector('dialog.resource-prompt'));
const escape = () => page.keyboard.press('Escape');
const blocked = () =>
  page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
const warnOnReload = async () => {
  assert.ok(await blocked());
  const warning = new Promise((resolve) =>
    page.once('dialog', async (modal) => {
      await modal.dismiss();
      resolve(modal.type());
    }),
  );
  await page.evaluate(() => location.reload());
  assert.equal(await warning, 'beforeunload');
};
const back = () => page.evaluate(() => history.back());
const forward = () => page.evaluate(() => history.forward());
try {
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://git.example.org',
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  });
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1] ?? '';
    if (path && path !== '/markdown' && request.method() !== 'GET')
      writes.push([request.method(), path, request.postData()]);
    if (path === '/projects/77' && request.method() === 'DELETE')
      return deletion.promise.then(() => request.respond({ status: 202 }));
    let data = [];
    if (path === '/markdown') data = { html: '' };
    if (path === '/user') data = { id: 1, name: 'Developer', username: 'dev' };
    if (path.endsWith('projects')) data = [project];
    if (path === '/projects/77') data = project;
    if (path === '/projects/77/labels') data = [{ id: 1, name: 'bug' }];
    if (path === '/groups/team' || path === '/groups/8') data = group;
    if (path === '/groups') data = [group];
    if (path.endsWith('/mirror/pull'))
      data = { id: 4, url: 'https://example.net/repo', enabled: true };
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  await page.setViewport({ width: 1200, height: 720 });
  await page.goto(base);
  await click('.home-project-row');
  await visible(manage);
  const projectUrl = page.url();
  await click('[title="Merge requests"]');
  await visible(create);
  const listUrl = page.url();

  await click(create);
  await visible(title);
  assert.ok(!(await blocked()));
  await fill(title, 'Unsaved request');
  // A second Escape without a new activation can force a native close in
  // Chromium. It must dismiss the prompt, preserving the draft and its guard.
  for (let attempt = 0; attempt < 2; attempt++) {
    await escape();
    await visible(discardMR);
    await escape();
    await editing();
    assert.equal(await value(title), 'Unsaved request');
    assert.ok(await blocked());
  }
  await warnOnReload();
  assert.equal(await value(title), 'Unsaved request');
  await back();
  await visible(discardMR);
  assert.equal(page.url(), listUrl);
  await escape();
  await editing();
  assert.equal(await value(title), 'Unsaved request');
  await page.focus(title);
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  assert.ok(!(await blocked()));
  await click(mr + ' button[aria-label="Labels"]');
  await visible(mr + ' .mr-filter:focus');
  await page.keyboard.press('Enter');
  await escape();
  await visible(mr + ' [title=bug]');
  assert.ok(await blocked());
  await back();
  await click(discardMR);
  await visible(manage);
  assert.equal(page.url(), projectUrl);
  assert.ok(!(await blocked()));

  await click(manage);
  await fill(name, 'Unsaved name');
  await warnOnReload();
  assert.equal(await value(name), 'Unsaved name');
  await forward();
  await visible(discard);
  assert.equal(page.url(), projectUrl);
  await escape();
  await dismissed();
  assert.equal(await value(name), 'Unsaved name');
  await click(resource + ' [data-section=export]');
  await forward();
  await visible(discard);
  await escape();
  await dismissed();
  await click(resource + ' [data-section=edit]');
  assert.equal(await value(name), 'Unsaved name');
  await fill(name, 'Demo');
  assert.ok(!(await blocked()));
  await click(resource + ' [data-section=pull]');
  const token = resource + ' input[name=password]';
  await fill(token, 'local-test-token');
  await page.$eval(token, (el) => {
    window.previousInput = el;
  });
  await page.keyboard.down('Alt');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.up('Alt');
  await visible(discard);
  assert.equal(page.url(), projectUrl);
  await escape();
  await dismissed();
  assert.equal(await value(token), 'local-test-token');
  await forward();
  await click(discard);
  await visible(create);
  assert.equal(page.url(), listUrl);
  assert.equal(await page.evaluate(() => window.previousInput.value), '');
  assert.ok(!(await blocked()));
  await back();
  await visible(manage);

  await click('a[href*="/group/team"]');
  await click('.group-workspace button[aria-label="Manage group"]');
  await fill(name, 'Unsaved team');
  await back();
  await visible(discard);
  await escape();
  await dismissed();
  assert.equal(await value(name), 'Unsaved team');
  await click(resource + ' button[type=submit]');
  await visible(resource + ' [role=status]');
  assert.ok(!(await blocked()));
  await click(resource + ' footer button');
  await gone(resource);
  await back();
  await visible(manage);
  await click(manage);
  await fill(name, 'Discard project name');
  await escape();
  await click(discard);
  await gone(resource);
  assert.ok(!(await blocked()));
  await page.reload();
  await visible(manage);
  // A clean dialog has no draft, but the server can already be processing a delete.
  await click(manage);
  await click(resource + ' [data-section=danger]');
  await click(resource + ' [data-action=delete]');
  await fill(resource + ' input:enabled[required]', project.path_with_namespace);
  assert.ok(!(await blocked()));
  const sent = page.waitForRequest((request) => request.method() === 'DELETE');
  await click(resource + ' button[type=submit]');
  await sent;
  assert.ok(await blocked());
  await escape();
  await escape();
  await visible(resource + ' button[type=submit]:disabled');
  await page.evaluate(() => {
    window.addEventListener(
      'popstate',
      () => {
        window.attemptedBack = true;
      },
      { once: true },
    );
    history.back();
  });
  await page.waitForFunction(
    (url) => window.attemptedBack && location.href === url,
    {},
    projectUrl,
  );
  assert.ok(await page.$(resource + ' button[type=submit]:disabled'));
  assert.equal(await page.$('dialog.resource-prompt[open]'), null);
  deletion.resolve();
  await gone(resource);
  await page.waitForFunction(
    () => new URL(location.href).searchParams.get('projectTab') === 'inactive',
  );
  assert.ok(!(await blocked()));
  assert.deepEqual(
    writes.map(([method, path]) => [method, path]),
    [
      ['PUT', '/groups/8'],
      ['DELETE', '/projects/77'],
    ],
  );
  assert.deepEqual(errors, []);
  console.log(
    'Draft and pending write protection on browser Back, Forward, Alt+Left, reload and discard passed',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes.map(([method, path]) => [method, path]),
  );
  throw error;
} finally {
  await browser.close();
}
