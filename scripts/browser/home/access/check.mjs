import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [],
  writes = [];
const site = 'access.example.test';
const keys = [
  'repository',
  'merge_requests',
  'builds',
  'forking',
  'issues',
  'wiki',
  'snippets',
  'releases',
  'pages',
  'package_registry',
  'container_registry',
  'environments',
  'feature_flags',
  'infrastructure',
  'analytics',
  'monitor',
  'requirements',
  'security_and_compliance',
  'model_experiments',
  'model_registry',
];
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  web_url: 'https://' + site + '/platform/portal',
  visibility: 'internal',
  description: 'Portal for the product team',
  default_branch: 'main',
  ...Object.fromEntries(keys.map((key) => [key + '_access_level', 'enabled'])),
  wiki_access_level: 'disabled',
  issues_access_level: 'private',
  package_registry_access_level: 'private',
  request_access_enabled: true,
};
let permissions = { edit: true, rename: true, visibility: true };
let scheduled = false;
const dialog = 'dialog.resource-dialog[open]';
const confirm = 'dialog.resource-prompt[open]';
const ok = confirm + ' footer button:last-child';
const save = dialog + ' [type=submit]';
const feature = (key) => dialog + ' select[name=' + key + '_access_level]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const value = (selector) => page.$eval(selector, (el) => el.value);
const read = (selector) => page.$eval(selector, (el) => el.innerText);
const show = async (section) => {
  if (await page.$eval('.resource-nav-trigger', (node) => !!node.getClientRects().length))
    await click('.resource-nav-trigger');
  await click(dialog + ' [data-section=' + section + ']');
};
const open = async () => {
  await click('main header button[aria-haspopup=dialog]');
  await visible(dialog + ' input[name=name]');
};
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/' + name + '.webp',
      type: 'webp',
      quality: 90,
    });
};
try {
  page.setDefaultTimeout(14000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1260, height: 810 });
  await page.evaluateOnNewDocument(
    (site, language) => {
      const account = {
        id: 'test',
        provider: 'gitlab',
        gitToken: 'fixture',
        gitlabUrl: 'https://' + site,
      };
      localStorage.setItem('githome.language', language);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ items: [account], activeId: account.id }),
      );
    },
    site,
    process.env.TEST_LANGUAGE ?? 'en',
  );
  await mockProxy(page, '*/git-proxy/' + site + '/*', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1];
    let data = [];
    if (url.pathname.endsWith('/api/graphql'))
      data = {
        data: {
          subject: {
            id: 'gid://gitlab/Project/77',
            markedForDeletion: scheduled,
            isSelfDeletionScheduled: false,
            userPermissions: permissions,
          },
        },
      };
    if (path === '/user') data = { id: 42, name: 'Tester', username: 'tester' };
    if (path === '/projects') data = [project];
    if (path === '/markdown') data = { html: '<p>Documentation</p>' };
    if (path && path !== '/markdown' && request.method() !== 'GET') {
      const body = JSON.parse(request.postData() || '{}');
      writes.push({ path, method: request.method(), body });
      if (path === '/projects/77' && request.method() === 'PUT') Object.assign(project, body);
    }
    if (path === '/projects/77') data = project;
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  await page.goto(base + '/repository/77');
  await open();
  await show('access');
  await visible(feature('repository'));
  assert.equal(await page.$$eval('[data-resource-features] select', (els) => els.length), 20);
  assert.equal(await value(feature('repository')), 'enabled');
  assert.equal(await value(feature('issues')), 'private');
  assert.equal(await value(feature('wiki')), 'disabled');
  await screen('features-initial');
  await page.select(feature('repository'), 'private');
  await visible('[data-match-repository]');
  assert.equal(await value(feature('builds')), 'enabled');
  await click('[data-match-repository]');
  await gone('[data-match-repository]');
  for (const key of ['repository', 'merge_requests', 'builds'])
    assert.equal(await value(feature(key)), 'private');
  await click('[data-feature-section=delivery] summary');
  await page.select(feature('package_registry'), 'public');
  await show('edit');
  await show('access');
  assert.equal(await value(feature('package_registry')), 'public');
  await click(save);
  await visible(confirm);
  assert.ok((await read(confirm)).includes('platform/portal'));
  assert.equal((await read(confirm)).split('→').length - 1, 4);
  await screen('features-confirm');
  await page.keyboard.press('Escape');
  await gone(confirm);
  assert.deepEqual(writes, []);
  await click(save);
  await visible(confirm);
  project.description = 'Another contributor changed this field';
  await click(ok);
  await visible(dialog + ' [role=status]');
  assert.deepEqual(writes, [
    {
      path: '/projects/77',
      method: 'PUT',
      body: {
        repository_access_level: 'private',
        merge_requests_access_level: 'private',
        builds_access_level: 'private',
        package_registry_access_level: 'public',
      },
    },
  ]);
  await click(dialog + ' footer button');
  await gone(dialog);

  await open();
  await page.select('select[name=visibility]', 'private');
  await click(save);
  await visible(dialog + ' [data-section=access][aria-current=page]');
  await visible(feature('pages') + '[aria-invalid=true]');
  await page.select(feature('pages'), 'private');
  await click(save);
  await visible(confirm);
  project.pages_access_level = 'disabled';
  await click(ok);
  await visible(dialog + ' footer [role=alert]');
  assert.equal(await value(feature('pages')), 'private');
  assert.equal(writes.length, 1);
  project.pages_access_level = 'enabled';
  await click(save);
  await visible(confirm);
  permissions = { ...permissions, visibility: false };
  await click(ok);
  await visible(dialog + ' footer [role=alert]');
  assert.equal(writes.length, 1);
  permissions.visibility = true;
  scheduled = true;
  await click(save);
  await visible(confirm);
  await click(ok);
  await visible(dialog + ' footer [role=alert]');
  assert.equal(writes.length, 1);
  scheduled = false;
  await click(save);
  await visible(confirm);
  await click(ok);
  await visible(dialog + ' [role=status]');
  assert.equal(writes.length, 2);
  assert.deepEqual(writes.at(-1).body, { visibility: 'private', pages_access_level: 'private' });
  await click(dialog + ' footer button');
  await gone(dialog);

  await page.setViewport({ width: 320, height: 668, hasTouch: true });
  await open();
  await show('access');
  await visible(feature('repository'));
  await page.select(feature('repository'), 'disabled');
  await visible('[data-match-repository]');
  await screen('features-mobile');
  for (const selector of [dialog, '.resource-body', '[data-resource-features]']) {
    assert.ok(
      await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth),
      selector + ' overflows',
    );
  }
  await click('[data-match-repository]');
  await click(save);
  await visible(confirm);
  await screen('features-mobile-confirm');
  assert.ok(await page.$eval(confirm, (el) => el.scrollWidth <= el.clientWidth));
  await page.keyboard.press('Escape');
  await gone(confirm);
  await page.keyboard.press('Escape');
  await visible(confirm);
  await click(ok);
  await gone(dialog);
  assert.equal(writes.length, 2);
  assert.deepEqual(errors, []);
  console.log(
    'Project feature access, dependencies, concurrent changes, access loss, parent deletion, 320px and discard passed',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) => el.innerText.slice(-640)),
    ),
  );
  await screen('features-failed');
  throw error;
} finally {
  await browser.close();
}
