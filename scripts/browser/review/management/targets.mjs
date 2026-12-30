import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const site = 'branch-rules.example.test';
const upstream = {
  id: 99,
  path_with_namespace: 'team/portal',
  default_branch: 'stable',
};
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  web_url: 'https://' + site + '/platform/portal',
  visibility: 'private',
  description: 'Product team',
  default_branch: 'main',
  merge_method: 'merge',
  squash_option: 'default_off',
  forked_from_project: upstream,
  merge_requests_template: 'From %{source_branch} to %{target_branch}',
};
const rule = (id, name, targetBranch) => ({
  id: 'gid://gitlab/Projects::TargetBranchRule/' + id,
  name,
  targetBranch,
});
const localRules = [
  rule(2, 'feature/*', 'develop'),
  rule(1, 'feature/login', 'stable'),
];
const upstreamRules = [rule(3, 'feature/*', 'upstream-dev')];
const branches = [
  'main',
  'stable',
  'develop',
  'feature/login',
  'release/v2',
  'upstream-dev',
];
const errors = [],
  reads = [],
  writes = [];
let available = true,
  adminProject = true,
  hold;
const graphql = async (request) => {
  const { query, variables } = JSON.parse(request.postData());
  if (query.includes('query ProjectTargetBranchRules')) {
    reads.push(variables.path);
    const current =
      variables.path === upstream.path_with_namespace ? upstream : project;
    const nodes = current === upstream ? upstreamRules : localRules;
    if (hold) {
      const { pause, waiting } = hold;
      hold = undefined;
      waiting.resolve();
      await pause.promise;
    }
    return {
      currentUser: { id: 'gid://gitlab/User/42' },
      project: {
        id: 'gid://gitlab/Project/' + current.id,
        fullPath: current.path_with_namespace,
        archived: false,
        markedForDeletion: false,
        userPermissions: { adminProject },
        licensedFeatureAvailability: { available },
        targetBranchRules: {
          count: nodes.length,
          nodes,
          pageInfo: { hasNextPage: false },
        },
      },
    };
  }
  if (query.includes('mutation')) writes.push(variables.input);
  if (query.includes('mutation ProjectTargetBranchRuleCreate')) {
    const next = rule(4, variables.input.name, variables.input.targetBranch);
    localRules.push(next);
    return {
      projectTargetBranchRuleCreate: { errors: [], targetBranchRule: next },
    };
  }
  if (query.includes('mutation ProjectTargetBranchRuleDestroy')) {
    const index = localRules.findIndex(
      (item) => item.id === variables.input.id,
    );
    if (index >= 0) localRules.splice(index, 1);
    return { projectTargetBranchRuleDestroy: { errors: [] } };
  }
  return {
    subject: {
      id: 'gid://gitlab/Project/77',
      markedForDeletion: false,
      isSelfDeletionScheduled: false,
      userPermissions: { edit: true, rename: true, visibility: true },
    },
  };
};
const dialog = 'dialog.resource-dialog[open]';
const rules = 'dialog.target-rules[open]';
const manage = dialog + ' [data-target-rules]';
const add = rules + ' [data-target-add]';
const pattern = rules + ' input[name=pattern]';
const submit = rules + ' button[type=submit]';
const rows = rules + ' [data-target-id]';
const composer = 'dialog.mr-management[open]';
const source = composer + ' input[name=source]';
const target = composer + ' input[name=target]';
const destination = composer + ' select[name=targetProject]';
const hint = composer + ' [data-target-rule]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const choose = async (selector, value) => {
  await fill(selector, value);
  await page.keyboard.press('Tab');
};
const waitValue = (selector, value) =>
  page.waitForFunction(
    (s, v) => document.querySelector(s)?.value === v,
    {},
    selector,
    value,
  );
const close = async () => {
  await click(rules + ' [data-target-close]');
  await gone(rules);
  await visible(manage);
};
const open = async () => {
  await click('main header button[aria-haspopup=dialog]');
  await visible(dialog + ' [name=name]');
  if (
    await page.$eval(
      '.resource-nav-trigger',
      (node) => !!node.getClientRects().length,
    )
  )
    await click('.resource-nav-trigger');
  await click(dialog + ' [data-section=merge]');
  await click(manage);
  await visible(rows);
};
const create = async (search = '') => {
  await page.goto(base + '/repository/77/merge-requests' + search);
  await click('main button[aria-label="New merge request"]');
  await visible(source);
};
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/target-' + name + '.webp',
      type: 'webp',
      quality: 90,
    });
};
const fits = async (selector) =>
  assert.ok(
    await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth + 1),
    selector,
  );
try {
  page.setDefaultTimeout(12000);
  page.on('dialog', (prompt) => {
    errors.push(prompt.type());
    void prompt.dismiss();
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1260, height: 810 });
  await page.evaluateOnNewDocument((site) => {
    const account = {
      id: 'test',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://' + site,
    };
    if (!localStorage.getItem('githome.language'))
      localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  }, site);
  await mockProxy(page, '*/git-proxy/' + site + '/*', async (request) => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1];
    let data = [];
    if (url.pathname.endsWith('/api/graphql'))
      data = { data: await graphql(request) };
    if (path === '/user') data = { id: 42, name: 'Tester', username: 'tester' };
    if (path?.endsWith('projects')) data = [project];
    if (path === '/projects/77') data = project;
    if (path === '/projects/99') data = { ...project, ...upstream };
    if (path === '/markdown') data = { html: '<p>Documentation</p>' };
    if (path?.endsWith('/repository/compare'))
      data = { commits: [], diffs: [] };
    if (path?.endsWith('/repository/branches'))
      data = branches.map((name) => ({ name, default: name === 'main' }));
    if (path === '/projects/77/repository/branches/release%2Fv2')
      data = { name: 'release/v2' };
    if (path && path !== '/markdown' && request.method() !== 'GET')
      writes.push({ path, method: request.method(), body: request.postData() });
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  await page.goto(base);
  await click('.home-project-row');
  await open();
  await fill(rules + ' [name=sample]', 'feature/login');
  await visible(rules + ' [data-target-preview]');
  assert.match(
    await page.$eval(rules + ' [data-target-preview]', (el) => el.textContent),
    /develop/,
  );
  await screen('list');
  await close();
  const method = dialog + ' [name=merge_method]';
  await page.select(method, 'ff');
  await click(manage);
  await click(add);
  await fill(pattern, 'feature/*');
  await visible(rules + ' [role=alert]');
  await fill(pattern, 'feature/x*');
  await visible(rules + ' fieldset [role=status]');
  const origin = page.url();
  await page.evaluate(() => history.back());
  await visible(rules + ' [data-target-discard]');
  assert.equal(page.url(), origin);
  assert.equal(await page.$('dialog.resource-prompt[open]'), null);
  await page.keyboard.press('Escape');
  await waitValue(pattern, 'feature/x*');
  await fill(pattern, 'release/*');
  await choose(rules + ' [name=target]', 'release/v2');
  await screen('editor');
  localRules.push(rule(5, 'hotfix/*', 'main'));
  await click(submit);
  await visible(rules + ' [role=alert]');
  await visible(submit + ':disabled');
  assert.deepEqual(writes, []);
  await click(rules + ' [data-target-refresh]');
  await visible(submit + ':enabled');
  await click(submit);
  await visible(rows + ':nth-child(4)');
  assert.deepEqual(writes, [
    {
      projectId: 'gid://gitlab/Project/77',
      name: 'release/*',
      targetBranch: 'release/v2',
    },
  ]);
  await click(rows + ':nth-child(4) button');
  await visible(submit + '.gh-btn-danger');
  await screen('delete');
  assert.equal(writes.length, 1);
  await click(submit);
  await visible(rows);
  assert.equal(await page.$(rows + ':nth-child(4)'), null);
  assert.deepEqual(writes[1], { id: rule(4).id });
  await close();
  await waitValue(method, 'ff');
  await page.select(method, 'merge');
  adminProject = false;
  await click(manage);
  await visible(rows);
  assert.equal(await page.$(add), null);
  assert.equal(await page.$(rows + ' button'), null);
  await close();
  available = false;
  await click(manage);
  await visible(rules + ' [role=alert]');
  assert.equal(await page.$(add), null);
  await close();
  available = adminProject = true;
  await click(dialog + ' footer button');
  await gone(dialog);
  console.log(
    '✓ Target branch test, overlap, discard guard, concurrent edits, create and delete, permissions and license',
  );
  await page.setViewport({ width: 320, height: 658, hasTouch: true });
  for (const language of ['ru', 'fr', 'zh-CN', 'en']) {
    await page.evaluate(
      (language) => localStorage.setItem('githome.language', language),
      language,
    );
    await page.reload();
    await open();
    await fits(rules);
    await fits(rules + ' .gh-dialog-body');
    await screen('list-' + language);
    await click(add);
    await fill(pattern, 'feature/team*');
    await choose(rules + ' [name=target]', 'release/v2');
    await fits(rules + ' .gh-dialog-body');
    await screen('editor-' + language);
    await click(rules + ' [data-target-close]');
    await fits(rules + ' footer');
    await screen('discard-' + language);
    await click(rules + ' [data-target-discard]');
    await visible(rows);
    await close();
    await click(dialog + ' footer button');
    await gone(dialog);
  }
  console.log('✓ Target branch rules at 320px in four languages');
  await page.setViewport({ width: 1260, height: 810, hasTouch: true });
  reads.length = 0;
  await create('?source_branch=feature%2Flogin&target_branch=stable');
  await waitValue(source, 'feature/login');
  await waitValue(target, 'stable');
  await waitValue(
    composer + ' [name=description]',
    'From feature/login to stable',
  );
  assert.deepEqual(reads, []);
  await page.keyboard.press('Escape');
  await gone(composer);
  const waiting = Promise.withResolvers(),
    pause = Promise.withResolvers();
  hold = { waiting, pause };
  await create('?merge_request%5Bsource_branch%5D=feature%2Flogin');
  await waitValue(source, 'feature/login');
  await Promise.race([
    waiting.promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('No rule lookup')), 10000).unref();
    }),
  ]);
  await visible(composer + ' button[type=submit]:disabled');
  await choose(target, 'stable');
  pause.resolve();
  await visible(hint + ' button');
  await waitValue(target, 'stable');
  await click(hint + ' button');
  await waitValue(target, 'develop');
  await waitValue(
    composer + ' [name=description]',
    'From feature/login to develop',
  );
  await screen('composer');
  await choose(source, 'topic');
  await waitValue(target, 'main');
  await choose(source, 'feature/login');
  await waitValue(target, 'develop');
  await page.select(destination, '99');
  await waitValue(target, 'upstream-dev');
  await choose(target, 'manual');
  await page.select(destination, '77');
  await waitValue(target, 'develop');
  await choose(target, 'release/v2');
  await page.select(destination, '99');
  await waitValue(target, 'manual');
  await page.select(destination, '77');
  await waitValue(target, 'release/v2');
  await page.setViewport({ width: 320, height: 658, hasTouch: true });
  await fits(composer + ' .mr-scroll');
  await screen('composer-mobile');
  assert.deepEqual(reads, [
    project.path_with_namespace,
    upstream.path_with_namespace,
  ]);
  assert.equal(writes.length, 2);
  assert.deepEqual(errors, []);
  console.log(
    '✓ MR source and target URLs, delayed rules, fork routing, template updates and manual overrides',
  );
} catch (error) {
  console.error(
    page.url(),
    errors,
    reads,
    writes,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) =>
        el.innerText.slice(-1600),
      ),
    ),
  );
  await screen('failed');
  throw error;
} finally {
  await browser.close();
}
