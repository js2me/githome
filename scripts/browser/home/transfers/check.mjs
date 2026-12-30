import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
const writes = [];
const group = {
  id: 8,
  name: 'Source',
  path: 'source',
  full_path: 'team/source',
  parent_id: 3,
  visibility: 'private',
};
const project = {
  id: 77,
  name: 'Demo',
  path: 'demo',
  path_with_namespace: 'team/demo',
  default_branch: 'main',
  visibility: 'private',
  web_url: 'https://gitlab.com/team/demo',
};
const user = { id: 14, name: 'Developer', full_path: 'dev', kind: 'user' };
const target = {
  id: 12,
  name: 'Backend',
  full_path: 'team/backend',
  kind: 'group',
};
const other = { ...target, id: 11, full_path: 'other/backend' };
const dialog = 'dialog.resource-dialog[open]';
const input = dialog + ' [role=combobox]';
const option = dialog + ' [role=option]';
const submit = dialog + ' [type=submit]';
const pathField = dialog + ' input:enabled[required]:not([role=combobox])';
const promote = dialog + ' [name=promote]';
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const disabled = () => page.$eval(submit, (node) => node.matches(':disabled'));
const selected = () => page.$eval(dialog + ' [name=target]', (node) => node.value);
const success = () =>
  page.waitForFunction(() =>
    document
      .querySelector('dialog.resource-dialog[open] [role=status]')
      ?.innerText.includes('accepted the transfer'),
  );
const fits = async () =>
  assert.ok(
    await page.$eval(dialog, (node) => {
      const body = node.querySelector('.resource-body');
      return (
        node.scrollWidth <= node.clientWidth &&
        body.scrollWidth <= body.clientWidth &&
        node.querySelector('footer').getBoundingClientRect().bottom <= innerHeight
      );
    }),
  );
const begin = async (kind = 'groups') => {
  await page.goto(base + (kind === 'groups' ? '/group/team%2Fsource' : '/repository/77'));
  await click(
    kind === 'groups'
      ? '.group-workspace button[aria-label="Manage group"]'
      : 'main header button[aria-label="Manage project"]',
  );
  if (page.viewport().width <= 680) await click(dialog + ' .resource-nav-trigger');
  await click(dialog + ' [data-section=danger]');
  await click(dialog + ' [data-action=transfer]');
  await visible(input);
};
let canCreate = true;
let renamed = false;
let allowed = true;
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://gitlab.com',
    };
    if (!localStorage.getItem('githome.language')) localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  });
  await mockProxy(page, '*/git-proxy/*', (request) => {
    const url = new URL(request.url());
    const path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
    let data = [];
    const headers = {};
    let status = 200;
    if (url.pathname.endsWith('/api/graphql')) {
      const query = JSON.parse(request.postData()).query;
      if (query.includes('GroupManagement'))
        data = {
          data: {
            subject: {
              id: 'gid://gitlab/Group/8',
              userPermissions: {
                edit: true,
                delete: true,
                createProject: true,
              },
            },
          },
        };
    }
    if (path === '/user')
      data = {
        id: 1,
        name: 'Developer',
        username: 'dev',
        can_create_group: canCreate,
      };
    if (path.endsWith('/projects')) data = [project];
    if (path === '/projects/77') data = project;
    if (path.includes('/repository/')) status = 404;
    if (path === '/groups/8' || path === '/groups/team/source') data = group;
    if (path === '/groups/12') data = renamed ? { ...target, full_path: 'other/new-path' } : target;
    if (path === '/groups/11') data = other;
    if (path === '/namespaces/14') data = user;
    if (path === '/namespaces') data = [user, other];
    if (path === '/groups') data = [other, target];
    if (path === '/groups/8/transfer_locations' && allowed) {
      if (url.searchParams.get('page') === '2') data = [target];
      else {
        data = [other];
        headers['X-Next-Page'] = '2';
      }
    }
    if (path && request.method() !== 'GET') {
      writes.push([request.method(), path, JSON.parse(request.postData())]);
      if (path === '/groups') data = { ...group, id: 25, full_path: 'team/backend/new-group' };
    }
    return request.respond({
      status,
      headers,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  await page.setViewport({ width: 320, height: 670 });
  await begin();
  await visible(promote);
  assert.ok(await disabled());
  assert.equal(await page.$eval(promote, (el) => el.checked), false);
  await fill(input, 'backend');
  await visible(option);
  await page.keyboard.press('Enter');
  assert.equal(await selected(), 'invalid');
  await fill(pathField, group.full_path);
  assert.ok(await disabled());
  await fill(input, 'team/backend');
  const more = dialog + ' [data-resource-action] .gh-btn.justify-self-start';
  await visible(more);
  assert.equal(await page.$(option), null);
  await click(more);
  await visible(option);
  await fits();
  await page.focus(input);
  await page.keyboard.press('Enter');
  assert.equal(await selected(), '12');
  assert.equal(await page.$eval(pathField, (el) => el.value), '');
  await fill(pathField, group.full_path);
  renamed = true;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.equal(writes.length, 0);
  renamed = false;
  allowed = false;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.equal(writes.length, 0);
  allowed = true;
  await click(submit);
  await success();
  assert.deepEqual(writes, [['POST', '/groups/8/transfer', { group_id: 12 }]]);

  await begin();
  await fill(pathField, group.full_path);
  await click(promote);
  assert.equal(await page.$eval(pathField, (el) => el.value), '');
  assert.ok(await disabled());
  assert.equal(await page.$eval(input, (el) => el.disabled), true);
  await fits();
  await fill(pathField, group.full_path);
  canCreate = false;
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.equal(writes.length, 1);
  canCreate = true;
  await click(submit);
  await success();
  assert.deepEqual(writes[1], ['POST', '/groups/8/transfer', {}]);

  canCreate = false;
  await begin();
  await fill(input, '#12');
  await visible(option);
  assert.equal(await page.$(promote), null);
  await page.keyboard.press('Enter');
  assert.equal(await selected(), '12');
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true });

  await page.setViewport({ width: 1200, height: 720 });
  await begin('projects');
  await fill(input, 'dev');
  await visible(option);
  assert.equal((await page.$$(option)).length, 1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await selected(), '14');
  await fill(pathField, project.path_with_namespace);
  await click(submit);
  await success();
  assert.deepEqual(writes[2], ['PUT', '/projects/77/transfer', { namespace: 14 }]);

  await page.goto(base);
  await click('.home-projects header button[aria-haspopup="dialog"]');
  await click('.resource-create-menu button:nth-child(2)');
  await visible(dialog + ' a[href="https://gitlab.com/groups/new"]');
  await page.setViewport({ width: 320, height: 670 });
  await fill(dialog + ' [name=name]', 'New group');
  assert.ok(await disabled());
  await fits();
  await fill(input, 'backend');
  await page.waitForFunction(() => document.querySelectorAll('[role=option]').length === 2);
  await page.keyboard.press('Enter');
  assert.ok(await disabled());
  await fill(input, 'team/backend');
  await visible(option);
  await page.keyboard.press('Enter');
  assert.equal(await selected(), '12');
  assert.ok(!(await disabled()));
  await click(submit);
  await page.waitForSelector(dialog, { hidden: true });
  assert.deepEqual(writes[3].slice(0, 2), ['POST', '/groups']);
  assert.equal(writes[3][2].parent_id, 12);
  for (const [locale, label] of [
    ['ru', 'Создать группу верхнего уровня'],
    ['fr', 'Créer un groupe de premier niveau'],
    ['zh-CN', '在 GitLab.com 上创建顶级群组'],
  ]) {
    await page.evaluate((language) => {
      localStorage.setItem('githome.language', language);
    }, locale);
    await page.goto(base);
    await click('[data-home-view=groups]');
    await click('.home-projects header button[aria-haspopup="dialog"]');
    await click('.resource-create-menu button:nth-child(2)');
    const link = await visible(dialog + ' a[href="https://gitlab.com/groups/new"]');
    assert.ok(await link.evaluate((el, text) => el.innerText.includes(text), label));
    assert.ok(await disabled());
    await fits();
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true });
  }
  assert.equal(writes.length, 4);
  assert.deepEqual(errors, []);
  console.log(
    'Destination choice, recheck, transfer, promotion and GitLab.com subgroup creation passed',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes,
    await page.evaluate(
      () =>
        document.querySelector('dialog[open]')?.innerText ?? document.body.innerText.slice(0, 300),
    ),
  );
  throw error;
} finally {
  await browser.close();
}
