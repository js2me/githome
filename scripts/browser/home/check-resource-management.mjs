import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  const writes = [];
  const groupReads = [];
  const projectSearches = [];
  let restricted = false;
  const project = {
    id: 77,
    name: 'Demo',
    path: 'demo',
    path_with_namespace: 'team/demo',
    description: '',
    visibility: 'private',
    web_url: 'https://git.example.org/team/demo',
    default_branch: 'main',
    merge_method: 'ff',
    lfs_enabled: true,
    only_allow_merge_if_pipeline_succeeds: true,
  };
  const group = { id: 8, name: 'Team', path: 'team', full_path: 'team', visibility: 'private' };
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error));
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
    if (path && request.method() !== 'GET')
      writes.push([request.method(), path, request.postData()]);
    let data = [];
    const headers = {};
    if (restricted && url.pathname.endsWith('/api/graphql')) {
      const query = JSON.parse(request.postData()).query;
      const userPermissions = {
        edit: false,
        delete: false,
        transfer: false,
        archive: false,
        createProject: false,
        mirrors: false,
        fork: false,
      };
      if (query.includes('ProjectManagement'))
        data = {
          data: {
            subject: { id: 'gid://gitlab/Project/77', userPermissions },
            currentUser: { starredProjects: { nodes: [{ id: 'gid://gitlab/Project/77' }] } },
          },
        };
      if (query.includes('GroupManagement'))
        data = {
          data: {
            subject: {
              id: 'gid://gitlab/Group/8',
              userPermissions,
              subgroupCreationLevel: 'maintainer',
              maxAccessLevel: { integerValue: 20 },
            },
          },
        };
    }
    if (path === '/user') data = { id: 1, name: 'Developer', username: 'dev' };
    if (path.endsWith('projects'))
      data = [{ ...project, archived: url.searchParams.get('active') === 'false' }];
    if (path === '/projects' && url.searchParams.has('search')) {
      const params = Object.fromEntries(url.searchParams);
      projectSearches.push(params);
      if (params.search === 'billing') {
        data = [{ ...project, id: 91, name: 'Billing', path_with_namespace: 'other/billing' }];
        if (params.page === '2')
          data = [{ ...project, id: 92, name: 'Billing', path_with_namespace: 'team/billing' }];
        else headers['X-Next-Page'] = '2';
      }
    }
    if (path === '/projects/77') data = project;
    if (path === '/projects/77' && request.method() === 'PUT')
      data = { ...project, ...JSON.parse(request.postData()) };
    if (path === '/namespaces/12') data = { id: 12, full_path: 'team/backend', kind: 'group' };
    if (path === '/projects/77/remote_mirrors')
      data = [
        {
          id: 4,
          url: 'https://example.net/group/mirror',
          enabled: true,
          update_status: 'finished',
          only_protected_branches: true,
          keep_divergent_refs: true,
        },
      ];
    if (path === '/projects/77/mirror/pull')
      data = {
        url: 'https://example.net/group/mirror',
        enabled: true,
        update_status: 'finished',
        only_mirror_protected_branches: true,
        mirror_trigger_builds: true,
        mirror_overwrites_diverged_branches: false,
      };
    if (path === '/groups/team' || path === '/groups/8') data = group;
    if (path === '/groups') {
      const params = Object.fromEntries(url.searchParams);
      groupReads.push(params);
      data = [group];
      if (params.active === 'false')
        data = [
          {
            ...group,
            id: 21,
            name: 'Pending',
            full_path: 'pending',
            marked_for_deletion_on: '2027-01-03',
          },
          { ...group, id: 22, name: 'Archive', full_path: 'archive', archived: true },
        ];
      else if (params.owned === 'true')
        data = [{ ...group, id: 15, name: 'Frontend', full_path: 'team/frontend' }];
      else if (params.search === 'backend') {
        data = [{ ...group, id: 11, name: 'Backend', full_path: 'another/backend' }];
        if (params.page === '2')
          data = [{ ...group, id: 12, name: 'Backend', full_path: 'team/backend' }];
        else headers['X-Next-Page'] = '2';
      } else if (params.all_available === 'true')
        data = [{ ...group, id: 17, name: 'Public', full_path: 'public' }];
    }
    return request.respond({
      headers,
      status: path.includes('/repository/') || path === '/groups/9' ? 404 : 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  const dialog = 'dialog.resource-dialog[open]';
  const discard = 'dialog.resource-prompt[open] button.gh-btn-danger';
  const click = (selector) => page.locator(selector).click();
  const section = (name) => click(`${dialog} [data-section="${name}"]`);
  const submit = `${dialog} [type=submit]`;
  const fits = async () =>
    assert.ok(
      await page.$eval(dialog, (node) => {
        const body = node.querySelector('.resource-body');
        return (
          node.clientWidth === node.scrollWidth &&
          body.clientWidth === body.scrollWidth &&
          node.querySelector('footer').getBoundingClientRect().bottom <= innerHeight
        );
      }),
    );

  await page.setViewport({ width: 320, height: 640 });
  await page.goto(base);
  await page.waitForSelector('[data-home-view=requests][aria-pressed=true]');
  await click('[data-home-view=projects]');
  await page.waitForSelector('.home-project-row', { visible: true });
  await page.select('.home-project-category', 'inactive');
  await page.waitForSelector('.home-project-archived');
  await click('.home-projects header button[aria-haspopup="dialog"]');
  await page.waitForSelector('.resource-create-menu', { visible: true });
  assert.ok(
    await page.$eval('.resource-create-menu', (node) => {
      const rect = node.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
    }),
  );
  await page.keyboard.press('End');
  assert.ok(await page.$('.resource-create-menu button:last-child:focus'));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.resource-create-menu', { hidden: true });
  assert.equal(groupReads.length, 0);
  const category = '.home-project-category';
  const input = '.home-project-search input';
  const row = (name) => `.home-project-row[title="${name}"]`;
  await click('[data-home-view=groups]');
  await page.waitForSelector(row('team'));
  assert.equal(await page.$eval(category, (el) => el.value), 'participating');
  assert.equal(groupReads.at(-1).all_available, 'false');
  assert.equal(groupReads.at(-1).active, 'true');
  assert.ok(
    await page.$eval(
      '.home-projects',
      (node) => node.scrollWidth <= node.clientWidth && document.body.scrollWidth <= innerWidth,
    ),
  );
  await page.select(category, 'inactiveGroups');
  await page.waitForSelector(row('pending'));
  assert.match(await page.$eval(row('pending'), (el) => el.innerText), /Pending deletion/);
  assert.match(await page.$eval(row('archive'), (el) => el.innerText), /Archived/);
  await page.select(category, 'owned');
  await page.waitForSelector(row('team/frontend'));
  await page.select(category, 'available');
  await page.waitForSelector(row('public'));
  await page.locator(input).fill('team/backend');
  await click('.home-explorer-list button.glass-control');
  await page.waitForSelector(row('team/backend'));
  assert.equal(await page.$(row('another/backend')), null);
  assert.equal(groupReads.at(-1).search, 'backend');
  assert.equal(groupReads.at(-1).page, '2');
  await click('[data-home-view=projects]');
  await page.waitForSelector('.home-project-archived');
  assert.equal(await page.$eval(category, (el) => el.value), 'inactive');
  assert.equal(await page.$eval(input, (el) => el.value), '');
  await page.select(category, 'contributed');
  await page.locator(input).fill('team/billing');
  await click('[data-search-projects]');
  await click('.home-explorer-list button.glass-control');
  await page.waitForSelector(row('team/billing'));
  assert.equal(await page.$(row('other/billing')), null);
  assert.equal(projectSearches.at(-1).search_namespaces, 'true');
  assert.equal(projectSearches.at(-1).membership, undefined);
  assert.equal(projectSearches.at(-1).search, 'billing');
  assert.equal(projectSearches.at(-1).page, '2');
  await page.select(category, 'starred');
  await page.waitForSelector('.home-explorer-list button.glass-control');
  assert.equal(projectSearches.at(-1).starred, 'true');
  await page.locator(input).fill('demo');
  await page.waitForFunction(
    () =>
      new URL(location.href).searchParams.get('projectQ') === 'demo' &&
      !document.querySelector('.home-projects .home-explorer-message'),
  );
  assert.equal(await page.$$eval('.home-project-row', (els) => els.length), 1);
  await click('[data-home-view=groups]');
  await page.waitForSelector(row('team/backend'));
  assert.equal(await page.$eval(input, (el) => el.value), 'team/backend');
  assert.equal(await page.$eval(category, (el) => el.value), 'available');
  await page.locator(input).fill('#9');
  await page.waitForFunction(() =>
    document.querySelector('.home-explorer-message')?.innerText.includes('No groups'),
  );
  await page.locator(input).fill('#8');
  await page.waitForSelector(row('team'));
  await page.setViewport({ width: 1280, height: 800 });
  await click('[data-directory=projects]');
  await page.waitForSelector(row('team/demo'), { visible: true });
  await click('[data-directory=groups]');
  await page.setViewport({ width: 320, height: 640 });
  await page.waitForSelector(row('team'), { visible: true });
  await click(row('team'));
  await page.waitForSelector('.group-workspace');
  assert.equal(new URL(page.url()).searchParams.get('groupQ'), null);
  assert.equal(new URL(page.url()).searchParams.get('projectQ'), null);
  assert.equal(new URL(page.url()).searchParams.get('account'), 'test');
  await page.goBack();
  await page.waitForSelector(row('team'));
  assert.equal(await page.$eval(input, (el) => el.value), '#8');
  await click(row('team'));
  await page.waitForSelector('.group-workspace');
  await click('.group-workspace button.gh-btn-primary');
  await click('.resource-create-menu button:first-child');
  await page.locator(`${dialog} [name=name]`).fill('Новый проект');
  assert.equal(await page.$eval(`${dialog} [name=path]`, (input) => input.value), 'novyy-proekt');
  assert.equal(await page.$eval(`${dialog} [name=target]`, (input) => input.value), '8');
  await fits();
  await page.keyboard.press('Escape');
  await page.waitForSelector(discard);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.resource-prompt'));
  assert.equal(await page.$eval(`${dialog} [name=name]`, (input) => input.value), 'Новый проект');
  await page.keyboard.press('Escape');
  await click(discard);
  await page.waitForSelector(dialog, { hidden: true });
  for (const state of [
    { archived: true },
    { marked_for_deletion_on: '2027-01-03' },
    { marked_for_deletion_at: '2027-01-03' },
  ]) {
    Object.assign(group, state);
    await page.reload();
    await page.waitForSelector('.group-workspace button[aria-label="Manage group"]');
    assert.equal(await page.$('.group-workspace button.gh-btn-primary'), null);
    await page.waitForSelector(
      `[data-resource-state="${state.archived ? 'archived' : 'pending'}"]`,
    );
    delete group[Object.keys(state)[0]];
  }

  await page.setViewport({ width: 1200, height: 720 });
  await page.goto(base + '/repository/77');
  await click('main header button[aria-label="Manage project"]');
  await section('actions');
  await click(`${dialog} [data-action=fork]`);
  await page.locator(`${dialog} [name=name]:enabled`).fill('New fork');
  await section('danger');
  await page.waitForSelector(discard);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.resource-prompt'));
  assert.equal(
    await page.$eval(`${dialog} [name=name]:enabled`, (input) => input.value),
    'New fork',
  );
  await section('danger');
  await click(discard);
  await click(`${dialog} [data-action=transfer]`);
  const target = page.locator(`${dialog} [role=combobox]`);
  const confirmation = page.locator(`${dialog} input:enabled[required]:not([role=combobox])`);
  await target.fill('12');
  await click(`${dialog} [role=option]`);
  await confirmation.fill('team/demo');
  assert.equal(await page.$eval(submit, (button) => button.disabled), false);
  await target.fill('15');
  await page.keyboard.press('Enter');
  assert.ok(await page.$eval(submit, (button) => button.disabled));
  assert.deepEqual(writes, []);
  await section('edit');
  await page.locator(`${dialog} [name=name]`).fill('Next');
  await section('merge');
  await click(`${dialog} [name=only_allow_merge_if_pipeline_succeeds]`);
  await section('danger');
  await click(`${dialog} [data-action=delete]`);
  await confirmation.fill('demo');
  assert.ok(await page.$eval(submit, (button) => button.disabled));
  await confirmation.fill('team/demo');
  project.path_with_namespace = 'team/renamed';
  await click(submit);
  await click(discard);
  await page.waitForSelector(`${dialog} [role=alert]`);
  assert.deepEqual(writes, []);
  project.path_with_namespace = 'team/demo';
  await section('edit');
  await fits();
  await click(submit);
  const policy = 'dialog.policy-prompt[open]';
  await page.waitForSelector(policy);
  assert.equal((await page.$$(policy + ' .resource-policy-row')).length, 2);
  assert.match(await page.$eval(policy, el => el.innerText), /Next/);
  assert.deepEqual(writes, []);
  await click(policy + ' footer button:last-child');
  await page.waitForSelector(`${dialog} [role=status]`);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].slice(0, 2), ['PUT', '/projects/77']);
  assert.deepEqual(JSON.parse(writes[0][2]), {
    name: 'Next',
    only_allow_merge_if_pipeline_succeeds: false,
  });
  await click(`${dialog} footer button`);
  await page.waitForSelector(dialog, { hidden: true });
  await click('main header button[aria-label="Manage project"]');
  await section('mirrors');
  await click(`${dialog} section .gh-btn-danger`);
  await page.waitForSelector(discard);
  assert.match(await page.$eval('.resource-prompt', (el) => el.innerText), /example\.net/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.resource-prompt'));
  assert.equal(writes.length, 1);
  await section('pull');
  await page.locator(`${dialog} input[name=url]`).fill('https://example.net/new');
  await page.locator(`${dialog} input[name=user]`).fill('mirror-user');
  await page.locator(`${dialog} input[name=password]`).fill('fixture');
  const savePull = `${dialog} [data-resource-action] .gh-btn-primary`;
  await click(savePull);
  await page.waitForSelector(discard);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.resource-prompt'));
  assert.equal(writes.length, 1);
  assert.equal(await page.$eval(`${dialog} [name=password]`, (input) => input.value), 'fixture');
  await click(savePull);
  await click(discard);
  await page.waitForSelector(`${dialog} [role=status]`);
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].slice(0, 2), ['PUT', '/projects/77/mirror/pull']);
  assert.deepEqual(JSON.parse(writes[1][2]), {
    url: 'https://example.net/new',
    auth_user: 'mirror-user',
    auth_password: 'fixture',
    enabled: true,
    mirror_trigger_builds: true,
    mirror_overwrites_diverged_branches: false,
    only_mirror_protected_branches: true,
  });
  restricted = true;
  await page.goto(base + '/repository/77');
  await click('main header button[aria-label="Manage project"]');
  await page.waitForSelector(`${dialog} [data-action=unstar]`);
  assert.deepEqual(
    await page.$$eval(`${dialog} [data-section]`, (nodes) => nodes.map((n) => n.dataset.section)),
    ['actions'],
  );
  assert.deepEqual(
    await page.$$eval(`${dialog} [data-action]`, (nodes) => nodes.map((n) => n.dataset.action)),
    ['unstar'],
  );
  await page.goto(base + '/group/team');
  await page.waitForSelector('.group-workspace button[aria-label="Manage group"]');
  assert.equal(await page.$('.group-workspace button.gh-btn-primary'), null);
  await click('.group-workspace button[aria-label="Manage group"]');
  await page.waitForSelector(`${dialog} [role=status]`);
  assert.equal(await page.$(`${dialog} [data-action], ${dialog} [type=submit]`), null);
  assert.equal(writes.length, 2);
  assert.deepEqual(errors, []);
  console.log('GitLab project and group navigation, drafts and deletion guard passed');
} finally {
  await browser.close();
}
