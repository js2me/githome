// Run with node scripts/browser/review/management/check.mjs.
// The local navigation demo rejects writes and blocks non-fixture GitLab hosts.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { host, mrIid, projectId } from '../../../demo/navigation/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';

process.env.GITHOME_DEMO_PORT = '0';
const { server } = await import('../../../demo/navigation/server.mjs');
await server.watcher.close();
const base = 'http://127.0.0.1:' + server.httpServer.address().port;
const list = base + '/repository/' + projectId + '/merge-requests';
const projectPath = '/git-proxy/' + host + '/api/v4/projects/' + projectId;
const requestPath = projectPath + '/merge_requests/' + mrIid;

const content = '<<<<<<< HEAD\nfirst\n=======\nsecond\n>>>>>>> main\n';
const users = ['Alice', 'Bob', 'Carol'].map((name, i) => ({
  id: i + 1,
  name,
  username: name.toLowerCase(),
}));
const labels = [
  { id: 1, name: 'bug', color: '#e12442' },
  { id: 2, name: 'archived', archived: true },
];
const writes = [];
const errors = [];
const upload = '/uploads/0123456789abcdef0123456789abcdef/shot.png';
let plainProject = false;
let failTemplate;
let heldRequest;
const holdRequest = (path, method = 'GET') => {
  const { promise, resolve, reject } = Promise.withResolvers();
  const timeout = setTimeout(
    () => reject(new Error('No request for ' + method + ' ' + path)),
    20000,
  );
  timeout.unref();
  heldRequest = {
    path,
    method,
    resolve: (release) => {
      clearTimeout(timeout);
      resolve(release);
    },
  };
  return promise;
};
const templatePath = projectPath + '/templates/merge_requests';
const upstreamPath = '/git-proxy/' + host + '/api/v4/projects/99';
const automatic = 'From %{source_branch} to %{target_branch}\n%{first_multiline_commit}';
const customized = '## Scope\n- [ ] Reviewed';
const previousDescription = 'Existing MR description';
let compareRequests = 0;
let unlinked = false;
let guest = false;
let browser;
try {
  const project = await (await fetch(base + projectPath)).json();
  const request = await (await fetch(base + requestPath)).json();
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  let page = await browser.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  const respond = (req) => {
    const { pathname: path } = new URL(req.url());
    const json = (data) =>
      req.respond({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    if (path === heldRequest?.path && req.method() === heldRequest.method) {
      heldRequest.resolve(() => respond(req));
      heldRequest = undefined;
      return;
    }
    if (req.method() === 'GET') {
      if (path === failTemplate) {
        failTemplate = undefined;
        return req.respond({ status: 503, body: 'Service unavailable' });
      }
      if (path === upstreamPath)
        return json({
          ...project,
          id: 99,
          default_branch: 'stable',
          merge_requests_template: 'Upstream %{source_branch} to %{target_branch}',
        });
      if (plainProject && path === templatePath) return json([]);
      if (path === templatePath)
        return json([
          { key: 'dEfAuLt', name: 'dEfAuLt' },
          { key: 'Release Notes', name: 'Release notes' },
        ]);
      if (path === upstreamPath + '/templates/merge_requests')
        return json([{ key: 'Default', name: 'Default' }]);
      if (path === templatePath + '/dEfAuLt') return json({ name: 'dEfAuLt', content: automatic });
      if (path === templatePath + '/Release%20Notes')
        return json({ name: 'Release notes', content: customized });
      if (path === projectPath + '/repository/compare') {
        compareRequests++;
        return json({
          commits: [{ id: 'abc', title: 'Feature', message: 'Feature\n\nDetails' }],
          diffs: [],
        });
      }
      if (path === projectPath)
        return json({
          ...project,
          ...(guest && { permissions: { project_access: { access_level: 10 } } }),
          forked_from_project: plainProject
            ? undefined
            : {
                id: 99,
                path_with_namespace: 'upstream/orders',
                default_branch: 'stable',
              },
        });
      if (path === requestPath)
        return json({
          ...request,
          description: previousDescription,
          has_conflicts: true,
          detailed_merge_status: 'conflict',
        });
      if (path === requestPath + '/blocks')
        return json([
          { id: 4 },
          ...(!unlinked
            ? [{ id: 8, blocking_merge_request: { ...request, iid: 10, title: 'Before' } }]
            : []),
        ]);
      if (path === requestPath + '/blockees')
        return json([{ id: 12, blocked_merge_request: { ...request, iid: 11, title: 'After' } }]);
      if (path.endsWith('/members/all')) return json(users);
      if (path.endsWith('/labels')) return json(labels);
      if (path.endsWith('/milestones')) return json([{ id: 6, title: 'v2' }]);
      if (path.endsWith('/99/repository/branches'))
        return json([{ name: 'stable', default: true }]);
    }
    if (path === requestPath + '/blocks/8' && req.method() === 'DELETE') {
      unlinked = true;
      return req.respond({ status: 204 });
    }
    if (path === projectPath + '/uploads' && req.method() === 'POST')
      return json({ url: upload, markdown: '![shot](' + upload + ')' });
    if (path.endsWith('/api/graphql')) {
      const { query, variables } = JSON.parse(req.postData());
      if (query.includes('query MrMetadata'))
        return json({
          data: {
            project: {
              userPermissions: { createLabel: !guest, uploadFile: false },
              mergeRequest: { userPermissions: { updateMergeRequest: !guest } },
            },
          },
        });
      if (query.includes('query ConflictFiles'))
        return json({
          data: {
            project: {
              mergeRequest: {
                diffHeadSha: request.sha,
                conflictFiles: {
                  nodes: ['a.ts', 'b.ts'].map((name) => ({
                    ourPath: name,
                    theirPath: name,
                    content,
                  })),
                  pageInfo: { hasNextPage: false, endCursor: null },
                },
              },
            },
          },
        });
      if (query.includes('mutation ResolveConflicts')) {
        writes.push(variables.input.files);
        return json({
          data: {
            mergeRequestResolveConflicts: {
              mergeRequest: { id: 'ok' },
              errors: [],
            },
          },
        });
      }
    }
    if (
      (path === requestPath || path === projectPath + '/merge_requests') &&
      ['PUT', 'POST', 'DELETE'].includes(req.method())
    ) {
      writes.push([req.method(), req.postData() ? JSON.parse(req.postData()) : null]);
      return json(request);
    }
    return req.continue().catch((error) => {
      // A navigation can cancel an in-flight background refresh before CDP resumes it.
      if (!/Invalid InterceptionId|Target closed/i.test(error.message)) errors.push(error.message);
    });
  };
  await mockProxy(page, base + '/git-proxy/*', respond);
  const dialog = '.mr-management[open]';
  const submit = dialog + ' button[type=submit]';
  const press = (key) => page.keyboard.press(key);
  const closed = () => page.waitForSelector(dialog, { hidden: true });
  const create = async () => {
    await page.goto(list, { waitUntil: 'domcontentloaded' });
    await page.locator('main button[aria-label="Новый MR"]').click();
    await page.waitForSelector(dialog + ' input[name=source]');
  };
  const action = async (label) => {
    if (!page.url().startsWith(list + '/' + mrIid))
      await page.goto(list + '/' + mrIid, { waitUntil: 'domcontentloaded' });
    await page.locator('header summary::-p-text(Действия)').click();
    await page
      .locator('header details[open] ::-p-aria([name="' + label + '"][role="button"])')
      .click();
    await page.waitForSelector(dialog);
  };
  const choose = async (label, query, multi = true) => {
    const trigger = dialog + ' button[aria-label="' + label + '"]';
    await page.locator(trigger).click();
    await page.waitForSelector(dialog + ' .mr-filter:focus');
    await page.keyboard.type(query);
    await press('Enter');
    if (multi) await press('Escape');
    assert.ok(
      await page.$eval(
        trigger,
        (el) => document.activeElement === el && el.getAttribute('aria-expanded') === 'false',
      ),
    );
  };
  const button = async (label) => {
    const selector = dialog + ' ::-p-aria([name="' + label + '"][role="button"])';
    const control = await page.waitForSelector(selector, { visible: true });
    await control.focus();
    await press('Enter');
  };
  const value = (selector) => page.$eval(dialog + ' ' + selector, (element) => element.value);
  const promptsBeforeUnload = () =>
    page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  const waitDescription = (expected) =>
    page.waitForFunction(
      (text) => document.querySelector('.mr-management [name=description]')?.value === text,
      {},
      expected,
    );
  const template = dialog + ' .mr-template';
  const replacement = '.mr-template-replace[open]';
  const chooseTemplate = async () => {
    await page.locator(template).click();
    await page.waitForSelector(dialog + ' .mr-filter:focus');
    await page.keyboard.type('release');
    await press('Enter');
    await page.waitForSelector(replacement);
    assert.equal(await page.$eval(replacement + ' pre', (el) => el.textContent), customized);
  };
  await page.setViewport({ width: 1380, height: 820 });
  await create();
  await waitDescription('From %{source_branch} to main\n%{first_multiline_commit}');
  assert.equal(
    await promptsBeforeUnload(),
    false,
    'Untouched automatic defaults are not user edits',
  );
  await press('Escape');
  await closed();
  await page.waitForSelector('main button[aria-label="Новый MR"]:focus');
  await press('Enter');
  await page.waitForSelector(dialog + ' input[name=source]:focus');
  await page.type('input[name=source]', 'delivery');
  await page.waitForSelector(dialog + ' [role=option]');
  await press('Enter');
  assert.equal(await value('[name=title]'), 'Delivery estimate');
  await waitDescription('From delivery-estimate to main\n%{first_multiline_commit}');
  assert.equal(compareRequests, 0);
  await button('Заполнить переменные');
  await waitDescription('From delivery-estimate to main\nFeature\n\nDetails');
  assert.equal(compareRequests, 1);
  await page.locator(dialog + ' [name=title]').fill('Check dates');
  const attach = async (paste) => {
    const started = holdRequest(projectPath + '/uploads', 'POST');
    await page.$eval(
      dialog + ' form',
      (form, paste) => {
        const data = new DataTransfer();
        data.items.add(new File(['mock'], 'shot.png', { type: 'image/png' }));
        if (paste) {
          const textarea = form.querySelector('[name=description]');
          textarea.dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
          );
        } else {
          const input = form.querySelector('[type=file]');
          input.files = data.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      },
      paste,
    );
    return started;
  };
  for (const paste of [true, false]) {
    const uploaded = await attach(paste);
    await page.waitForSelector(dialog + ' [name=targetProject]:disabled');
    assert.ok(await page.$eval(template, (button) => button.disabled));
    assert.ok(await page.$eval(submit, (button) => button.disabled));
    assert.deepEqual(writes, []);
    await uploaded();
    await page.waitForSelector(dialog + ' [name=targetProject]:enabled');
    assert.ok(
      (await value('[name=description]')).includes(
        'https://' + host + '/-/project/' + projectId + upload,
      ),
    );
    await page.locator(dialog + ' [name=description]').fill('');
  }
  console.log('✓ Pasting or selecting an image pauses submission and keeps its project reference');
  await page.locator(dialog + ' [name=description]').fill('**Ready**');
  await page.click(dialog + ' [name=draft]');
  await choose('Ревьюеры', 'alice');
  await choose('Ревьюеры', 'bob');
  await choose('Ответственные', 'carol');
  await choose('Лейблы', 'bug');
  await choose('Веха', 'v2', false);
  const targetProject = (id) => page.select(dialog + ' [name=targetProject]', String(id));
  await targetProject(99);
  assert.equal(await value('[name=target]'), 'stable');
  await page.waitForSelector(template + ':enabled');
  assert.equal(await value('[name=description]'), '**Ready**');
  await page.locator(dialog + ' input[name=target]').fill('release');
  await press('Escape');
  await page.click('.mr-settings summary');
  await page.click('input[name=collaboration]');
  await page.click('.mr-settings summary');
  await choose('Ревьюеры', 'carol');
  await targetProject(projectId);
  assert.equal(await value('[name=target]'), 'main');
  const selected = (label) =>
    page.$eval(
      dialog + ' button[aria-label="' + label + '"] .mr-meta-values',
      (el) => el.textContent,
    );
  assert.match(await selected('Ревьюеры'), /Alice.*Bob/);
  assert.match(await selected('Лейблы'), /bug/);
  await targetProject(99);
  assert.equal(await value('[name=target]'), 'release');
  assert.equal(await page.$eval('input[name=collaboration]', (el) => el.checked), true);
  assert.match(await selected('Ревьюеры'), /Carol/);
  assert.doesNotMatch(await selected('Ревьюеры'), /Alice|Bob/);
  await targetProject(projectId);
  await page.click('.mr-settings summary');
  await page.click('input[name=squash]');
  await page.click('.mr-settings summary');
  await button('Предпросмотр');
  await page.click(submit);
  await closed();
  assert.deepEqual(writes.shift(), [
    'POST',
    {
      source_branch: 'delivery-estimate',
      target_branch: 'main',
      title: 'Draft: Check dates',
      description: '**Ready**',
      reviewer_ids: [1, 2],
      assignee_ids: [3],
      labels: 'bug',
      milestone_id: 6,
      squash: true,
    },
  ]);
  console.log('✓ MR creation, keyboard pickers, preview and collapsed options');
  await page.waitForSelector('header summary::-p-text(Действия)');
  await action('Изменить MR');
  await page.waitForSelector(template + ':enabled');
  assert.equal(await value('[name=description]'), previousDescription);
  await chooseTemplate();
  await press('Escape');
  await page.waitForSelector(replacement, { hidden: true });
  await page.waitForSelector(template + ':focus');
  assert.equal(await value('[name=description]'), previousDescription);
  await page.waitForSelector(
    dialog + ' [data-comment-editor-toolbar] button:last-of-type:disabled',
  );
  await press('Escape');
  await closed();
  await page.waitForSelector('header summary:focus');
  await action('Изменить MR');
  await choose('Ревьюеры', 'alice');
  await choose('Ревьюеры', 'alice');
  await page.click(submit);
  await closed();
  assert.deepEqual(writes, [], 'unchanged assignments must not replace concurrent edits');
  await action('Изменить MR');
  await page.locator(dialog + ' [name=title]').fill('New title');
  await press('Escape');
  await button('Продолжить правку');
  await page.waitForSelector(dialog + ' input[name=title]:focus');
  await press('Escape');
  await page.waitForSelector(dialog + ' footer button:focus');
  await press('Escape');
  await page.waitForSelector(dialog + ' input[name=title]:focus');
  assert.equal(await value('[name=title]'), 'New title');
  await page.click(submit);
  await closed();
  assert.deepEqual(writes.shift(), ['PUT', { title: 'New title' }]);
  await action('Изменить MR');
  await chooseTemplate();
  await page.click(replacement + ' .gh-btn-primary');
  await waitDescription(customized);
  assert.equal(await promptsBeforeUnload(), true);
  const beforeBack = page.url();
  await page.evaluate(() => history.back());
  await button('Продолжить правку');
  assert.equal(page.url(), beforeBack);
  assert.equal(await promptsBeforeUnload(), true);
  assert.equal(await value('[name=description]'), customized);
  await page.click(submit);
  await closed();
  assert.deepEqual(writes.shift(), ['PUT', { description: customized }]);
  console.log(
    '✓ Template selection, cancel, confirmation, discard protection and explicit commit expansion',
  );
  await action('Зависимости MR');
  await page.waitForSelector(dialog + ' a::-p-text(Before)');
  await page.waitForSelector(dialog + ' a::-p-text(After)');
  assert.equal((await page.$$(dialog + ' .mr-content .gh-btn-danger')).length, 1);
  await button('Убрать связь');
  assert.equal(unlinked, false);
  await button('Подтвердить удаление');
  await page.waitForSelector(dialog + ' a::-p-text(Before)', { hidden: true });
  assert.equal(unlinked, true);
  await press('Escape');
  await closed();
  console.log('✓ Both dependency directions are shown and a hidden blocker cannot be removed');
  await action('Разрешить конфликты');
  await button('Оставить верхний блок');
  assert.ok(await page.$eval(submit, (el) => el.disabled));
  await page.click('button[aria-label="Следующий файл"]');
  await button('Оставить оба');
  await button('Отменить выбор');
  await button('Оставить нижний');
  await page.click(submit);
  await closed();
  assert.deepEqual(
    writes.shift().map(({ content }) => content),
    ['first\n', 'second\n'],
  );
  await action('Удалить MR');
  await page.type(dialog + ' [name=confirm]', '!0');
  assert.ok(await page.$eval(submit, (el) => el.disabled));
  await page.locator(dialog + ' [name=confirm]').fill('!' + mrIid);
  const deletion = holdRequest(requestPath, 'DELETE');
  const deletingUrl = page.url();
  await page.click(submit);
  const releaseDelete = await deletion;
  assert.equal(await promptsBeforeUnload(), true);
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('No history navigation')), 5000);
        addEventListener(
          'popstate',
          () => {
            clearTimeout(timeout);
            resolve();
          },
          { once: true },
        );
        history.back();
      }),
  );
  await page.waitForFunction((url) => location.href === url, {}, deletingUrl);
  assert.ok(await page.$eval(submit, (el) => el.disabled));
  assert.equal(await promptsBeforeUnload(), true);
  await releaseDelete();
  await closed();
  await page.waitForFunction(
    (path) => location.pathname !== path,
    {},
    new URL(deletingUrl).pathname,
  );
  assert.equal(await promptsBeforeUnload(), false);
  assert.deepEqual(writes.shift(), ['DELETE', null]);
  console.log(
    '✓ Edit guard, multi-file conflict resolution, confirmed deletion and pending write protection',
  );
  const defaultRequest = holdRequest(templatePath + '/dEfAuLt');
  await create();
  const delayedTemplate = await defaultRequest;
  await page.locator(dialog + ' [name=description]').fill('My draft');
  await delayedTemplate();
  await page.waitForSelector(template + '[aria-busy=false]');
  assert.equal(await value('[name=description]'), 'My draft');
  await press('Escape');
  await button('Не сохранять');
  await closed();
  console.log('✓ A delayed template cannot replace typed text');
  const catalogRequest = holdRequest(templatePath);
  await create();
  const releaseCatalog = await catalogRequest;
  assert.ok(await page.$eval(dialog, (el) => el.open));
  await page.locator(dialog + ' input[name=source]').fill('topic');
  await press('Escape');
  assert.ok(await page.$eval(submit, (el) => el.disabled));
  await releaseCatalog();
  await waitDescription('From topic to main\n%{first_multiline_commit}');
  await page.waitForSelector(submit + ':enabled');
  const projectRequest = holdRequest(upstreamPath);
  await targetProject(99);
  const releaseProject = await projectRequest;
  assert.equal(await value('[name=target]'), 'stable');
  assert.equal(await value('[name=description]'), '');
  assert.ok(await page.$eval(submit, (el) => el.disabled));
  await page.$eval(dialog + ' form', (form) => form.requestSubmit());
  assert.deepEqual(writes, []);
  failTemplate = upstreamPath;
  await releaseProject();
  await page.waitForSelector(submit + ':enabled');
  assert.equal(await value('[name=description]'), '');
  await button('Повторить загрузку');
  await waitDescription('Upstream topic to stable');
  await press('Escape');
  await button('Не сохранять');
  await closed();
  console.log(
    '✓ Opening does not await templates and no fork default leaks into a delayed or failed target',
  );
  for (const path of [templatePath, templatePath + '/dEfAuLt']) {
    failTemplate = path;
    await create();
    await button('Повторить загрузку');
    await waitDescription('From %{source_branch} to main\n%{first_multiline_commit}');
    assert.equal(await promptsBeforeUnload(), false);
    await press('Escape');
    await closed();
  }
  console.log('✓ Retrying failed template list and content reads restores the default');
  await page.setViewport({
    width: 320,
    height: 540,
    hasTouch: true,
    isMobile: true,
  });
  await create();
  await waitDescription('From %{source_branch} to main\n%{first_multiline_commit}');
  assert.ok(
    await page.$eval(dialog, (el) => {
      const body = el.querySelector('.mr-scroll');
      const foot = el.querySelector('footer');
      const before = foot.getBoundingClientRect().bottom;
      body.scrollTop = body.scrollHeight;
      const ok =
        body.scrollTop > 0 &&
        body.scrollWidth === body.clientWidth &&
        before === foot.getBoundingClientRect().bottom &&
        before <= innerHeight;
      body.scrollTop = 0;
      return ok;
    }),
  );
  await page.type(dialog + ' input[name=source]', 'main');
  await press('Escape');
  assert.ok(await page.$eval(submit, (el) => el.disabled));
  await targetProject(99);
  assert.equal(await value('[name=target]'), 'stable');
  await waitDescription('Upstream main to stable');
  await page.click(submit);
  await closed();
  assert.deepEqual(writes.shift(), [
    'POST',
    {
      title: 'Main',
      description: 'Upstream main to stable',
      source_branch: 'main',
      target_branch: 'stable',
      target_project_id: 99,
    },
  ]);
  // Each fixture needs a fresh project cache.
  const newSession = async () => {
    await page.close();
    page = await (await browser.createBrowserContext()).newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (error) => errors.push(error.message));
    await mockProxy(page, base + '/git-proxy/*', respond);
    await page.setViewport({ width: 1380, height: 820 });
  };
  plainProject = true;
  await newSession();
  await create();
  assert.equal(await page.$(dialog + ' [name=targetProject]'), null);
  assert.equal(await promptsBeforeUnload(), false);
  const uploaded = await attach(true);
  assert.equal(await promptsBeforeUnload(), true);
  await press('Escape');
  assert.ok(await page.$eval(dialog + ' footer button', (el) => el.disabled));
  assert.equal(await value('[name=description]'), '');
  await uploaded();
  await waitDescription('![shot](' + upload + ')');
  assert.equal(await promptsBeforeUnload(), true);
  await press('Escape');
  await button('Не сохранять');
  await closed();
  assert.equal(await promptsBeforeUnload(), false);
  console.log('✓ A pending upload alone protects an untouched dialog until its link is inserted');
  plainProject = false;
  guest = true;
  await newSession();
  await page.goto(list + '/' + mrIid, { waitUntil: 'domcontentloaded' });
  await page.locator('header summary::-p-text(Действия)').click();
  await page.waitForSelector('header details[open] ::-p-text(Зависимости MR)');
  const menu = await page.$eval('header details[open]', (el) => el.innerText);
  assert.doesNotMatch(menu, /Изменить MR|Перебазировать|Удалить MR|Ограничить обсуждение/);
  assert.equal(await page.$('header button[aria-label="Изменить MR"]'), null);
  await page.goto(list, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-mr-list-filter=opened]');
  await page.waitForSelector('main button[data-workspace-href*="/merge-requests/"]');
  assert.equal(await page.$('main button[aria-label="Новый MR"]'), null);
  assert.deepEqual(errors, []);
  assert.deepEqual(writes, []);
  console.log('✓ Touch layout, branch validation and upstream project selection');
} finally {
  await browser?.close();
  await server.close();
}
