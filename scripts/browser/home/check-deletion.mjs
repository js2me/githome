// Isolated GitLab fixture. All API traffic, including DELETE, is intercepted.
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
  const errors = [],
    writes = [];
  const group = {
    id: 8,
    name: 'Team',
    path: 'team',
    full_path: 'team',
    visibility: 'private',
    parent_id: null,
  };
  const parent = { ...group, id: 3 };
  const project = {
    id: 77,
    name: 'Portal',
    path: 'portal',
    path_with_namespace: 'team/portal',
    visibility: 'private',
    default_branch: 'main',
    web_url: 'https://git.example.org/team/portal',
  };
  let allowed = true;
  const marked = (item) => !!(item.marked_for_deletion_on || item.marked_for_deletion_at);
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error));
  await page.evaluateOnNewDocument(() => {
    const account = {
      id: 'team',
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
  await mockProxy(page, '*/git-proxy/*', (req) => {
    const url = new URL(req.url()),
      path = decodeURIComponent(url.pathname.split('/api/v4')[1] ?? '');
    let status = 200,
      data = [];
    const groups = group.parent_id === parent.id ? [group, parent] : [group];
    if (url.pathname.endsWith('/api/graphql')) {
      const { query, variables } = JSON.parse(req.postData());
      if (/(Group|Project)Management/.test(query)) {
        const isGroup = query.includes('GroupManagement');
        const subject = isGroup
          ? groups.find((item) => item.full_path === variables.path)
          : project;
        const own = marked(subject);
        const inherited =
          subject !== parent &&
          (subject === project || subject.parent_id === parent.id) &&
          marked(parent);
        data = {
          data: {
            subject: {
              id: `gid://gitlab/${isGroup ? 'Group' : 'Project'}/${subject.id}`,
              userPermissions: { delete: allowed },
              ...(query.includes('markedForDeletion') && { markedForDeletion: own || inherited }),
              isSelfDeletionScheduled: own,
              isSelfDeletionInProgress: false,
              ...(own && { permanentDeletionDate: '2027-03-05' }),
            },
          },
        };
      }
    }
    if (path === '/user') data = { id: 1, username: 'dev', name: 'Developer' };
    const matchingGroup = groups.find(
      (item) => path === '/groups/' + item.id || path === '/groups/' + item.full_path,
    );
    if (matchingGroup) data = matchingGroup;
    if (path === '/groups/8/subgroups') status = 403;
    if (path === '/projects/77') data = project;
    if (path.includes('/repository/')) status = 404;
    if (path && req.method() !== 'GET') {
      writes.push([req.method(), path, Object.fromEntries(url.searchParams)]);
      if (req.method() === 'DELETE') status = 202;
      if (path === '/groups/8/restore') {
        delete group.marked_for_deletion_on;
        group.full_path = 'team/recovered';
        data = group;
      }
      if (path === '/groups/3/restore') {
        delete parent.marked_for_deletion_on;
        data = parent;
      }
    }
    return req.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
  });

  const dialog = 'dialog.resource-dialog[open]';
  const button = dialog + ' [type=submit]';
  const toggle = dialog + ' [name=purgeAcknowledged]';
  const click = (selector) => page.locator(selector).click();
  const inside = (selector) => click(dialog + ' ' + selector);
  const manageGroup = async (item = group) => {
    await page.goto(base + '/group/' + encodeURIComponent(item.full_path));
    await click('.group-workspace button[aria-label="Manage group"]');
    await page.waitForSelector(dialog);
  };
  const manageProject = async () => {
    await page.goto(base + '/repository/77');
    await click('main header button[aria-label="Manage project"]');
    await page.waitForSelector(dialog);
  };
  const danger = async (action) => {
    if (page.viewport().width <= 680) await inside('.resource-nav-trigger');
    await inside('[data-section=danger]');
    await inside('[data-action=' + action + ']');
  };
  const typePath = async (value) => {
    const input = dialog + ' input.gh-input:enabled[required]';
    await page.locator(input).fill(value);
  };
  const disabled = () => page.$eval(button, (btn) => btn.disabled);
  const waitList = async (category) =>
    page.waitForFunction(
      (category) => document.querySelector('.home-project-category')?.value === category,
      {},
      category,
    );

  await page.setViewport({ width: 320, height: 640 });
  await manageGroup();
  await danger('delete');
  await typePath('team');
  await click(button);
  await waitList('inactiveGroups');
  assert.deepEqual(writes, [['DELETE', '/groups/8', {}]]);
  group.marked_for_deletion_on = '2027-02-03';
  await manageGroup();
  await page.waitForSelector(button);
  assert.match(await page.$eval(dialog, (el) => el.innerText), /2027-03-05/);
  assert.equal(await page.$(dialog + ' [data-section=danger]'), null);
  assert.equal(await page.$eval(button, (el) => el.innerText), 'Restore');
  await page.keyboard.press('Escape');

  group.full_path = 'team/pending';
  group.parent_id = 3;
  await manageGroup();
  await danger('purge');
  await typePath(group.full_path);
  assert.ok(await disabled());
  await click(toggle);
  assert.equal(await disabled(), false);
  await inside('[aria-label="Back"]');
  await inside('[data-action=purge]');
  assert.ok(await disabled());
  assert.equal(await page.$eval(toggle, (input) => input.checked), false);
  assert.equal(writes.length, 1);
  await manageGroup();
  await click(button);
  await page.waitForSelector('.group-workspace-path');
  await page.waitForFunction(
    () => document.querySelector('.group-workspace-path')?.innerText === 'team/recovered',
  );
  assert.deepEqual(writes.at(-1), ['POST', '/groups/8/restore', {}]);

  await page.setViewport({ width: 1200, height: 740 });
  const waitForParent = async (selector) => {
    await page.waitForFunction(
      (selector) =>
        document
          .querySelector(selector)
          ?.innerText.includes('Deletion is managed by a parent group.'),
      {},
      selector,
    );
  };
  // Scheduling the parent while a confirmation is open must stop the child
  // DELETE, which GitLab otherwise accepts without actually scheduling it.
  await manageProject();
  await danger('delete');
  await typePath(project.path_with_namespace);
  parent.marked_for_deletion_on = '2027-02-03';
  await click(button);
  await waitForParent(dialog + ' [role=alert]');
  assert.equal(writes.length, 2);
  await page.keyboard.press('Escape');
  await manageProject();
  await waitForParent(dialog);
  assert.equal(await page.$(button), null);
  await page.keyboard.press('Escape');
  await manageGroup();
  await waitForParent(dialog);
  assert.equal(await page.$(button), null);
  assert.equal(await page.$('.group-workspace button.gh-btn-primary'), null);
  assert.ok(await page.$('.group-workspace [data-resource-state=pending]'));
  assert.equal(writes.length, 2);
  await page.keyboard.press('Escape');
  await manageGroup(parent);
  await click(button);
  await page.waitForSelector(dialog, { hidden: true });
  assert.deepEqual(writes.at(-1), ['POST', '/groups/3/restore', {}]);
  await manageGroup();
  await danger('delete');
  assert.ok(await page.$('.group-workspace button.gh-btn-primary'));
  assert.equal(await page.$('.group-workspace [data-resource-state=pending]'), null);
  await page.keyboard.press('Escape');
  await manageProject();
  await danger('delete');
  await typePath(project.path_with_namespace);
  await click(button);
  await waitList('inactive');
  assert.deepEqual(writes.at(-1), ['DELETE', '/projects/77', {}]);
  project.marked_for_deletion_at = '2027-02-03';
  project.path_with_namespace = 'team/portal-deletion_scheduled-77';
  await manageProject();
  await danger('purge');
  await typePath('team/portal');
  await click(toggle);
  assert.ok(await disabled());
  await typePath(project.path_with_namespace);
  allowed = false;
  await click(button);
  await page.waitForSelector(dialog + ' [role=alert]');
  assert.equal(writes.length, 4);
  allowed = true;
  await manageProject();
  await danger('purge');
  await typePath(project.path_with_namespace);
  await click(toggle);
  await click(button);
  await waitList('inactive');
  assert.deepEqual(writes.at(-1), [
    'DELETE',
    '/projects/77',
    { full_path: project.path_with_namespace, permanently_remove: 'true' },
  ]);
  assert.equal(writes.length, 5);
  assert.deepEqual(errors, []);
  console.log(
    'Deletion, parent and child restoration, permanent removal, access recheck and mobile confirmation passed',
  );
} finally {
  await browser.close();
}
