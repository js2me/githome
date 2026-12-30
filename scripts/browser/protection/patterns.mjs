import assert from 'node:assert/strict';
import { mockProxy } from '../mock-proxy.mjs';

export async function checkProtectionPatterns(browser, base) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(25000);
  const screen = async (name) => {
    if (process.env.GITHOME_SCREENSHOTS)
      await page.screenshot({
        path: process.env.GITHOME_SCREENSHOTS + '/protection-' + name + '.webp',
      });
  };
  const refs = ['main', 'release/1', 'release/mobile/beta', 'Release/1', 'dev'];
  const protectedRule = {
    id: 1,
    name: 'release/1',
    inherited: true,
    allow_force_push: false,
    code_owner_approval_required: true,
    merge_access_levels: [{ id: 5, access_level: 40 }],
    push_access_levels: [{ id: 6, access_level: 0 }],
    unprotect_access_levels: [],
  };
  const rules = [protectedRule, { ...protectedRule, id: 2, name: '*-stable' }];
  const writes = [];
  const click = (s) => page.locator(s).click();
  const visible = (s) => page.waitForSelector(s, { visible: true });
  const hidden = (s) => page.waitForSelector(s, { hidden: true });
  const text = (s) => page.$eval(s, (el) => el.innerText);
  const fill = (s, v) => page.locator(s).fill(v);
  const search = 'input[aria-label="Search branches"]';
  const select = '#branch-value';
  const save = 'fieldset button.gh-btn-primary';
  const dialog = 'dialog.protection-confirm[open]';
  const apply = dialog + ' footer button:last-child';
  const name = 'release/*';
  const edit = 'article button[aria-label="Edit access"]';
  const unprotect = 'article button[aria-label="Unprotect"]';
  const error = '[role=alert]';
  const choose = async (pattern) => {
    await click(select);
    await fill(search, pattern);
    await visible('[data-branch="' + pattern + '"]');
    await page.focus(search);
    await page.keyboard.press('Enter');
    await hidden(search);
  };
  try {
    await page.setViewport({ width: 1280, height: 850, hasTouch: true });
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('githome.language', 'en');
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({
          activeId: 'fixture',
          items: [
            {
              id: 'fixture',
              provider: 'gitlab',
              gitlabUrl: 'https://gitlab.example',
              gitToken: 'test',
            },
          ],
        }),
      );
    });
    await mockProxy(page, '*/git-proxy/*', async (req) => {
      const site = new URL(req.url());
      const path = site.pathname.split('/api/v4').at(-1);
      const send = (data, status = 200, headers = {}) =>
        req.respond({
          status,
          contentType: 'application/json',
          body: JSON.stringify(data),
          headers,
        });
      if (path.endsWith('/api/graphql')) return send({ data: { project: {} } });
      if (path === '/user') return send({ id: 1, username: 'alex' });
      if (path === '/projects/77')
        return send({
          id: 77,
          name: 'Test',
          path_with_namespace: 'group/test',
          web_url: 'https://gitlab.example/group/test',
          permissions: { project_access: { access_level: 40 } },
        });
      if (path === '/projects/77/repository/branches') {
        const list = refs.map((name) => ({ name }));
        return site.searchParams.get('page') === '2'
          ? send(list.slice(2))
          : send(list.slice(0, 2), 200, { 'X-Next-Page': '2' });
      }
      if (path.startsWith('/projects/77/repository/branches/')) {
        errors.push('A wildcard must never be checked as a literal branch');
        return send({}, 404);
      }
      if (path === '/projects/77/protected_branches' && req.method() === 'GET') return send(rules);
      if (path.startsWith('/projects/77/protected_branches')) {
        const body = req.postData() && JSON.parse(req.postData());
        writes.push({ method: req.method(), path, body });
        if (req.method() === 'POST') {
          const created = {
            id: 9,
            name: body.name,
            inherited: false,
            allow_force_push: body.allow_force_push,
            code_owner_approval_required: body.code_owner_approval_required,
            merge_access_levels: [{ id: 41, access_level: body.merge_access_level }],
            push_access_levels: [{ id: 42, access_level: body.push_access_level }],
            unprotect_access_levels: [{ id: 43, access_level: body.unprotect_access_level }],
          };
          rules.push(created);
          return send(created, 201);
        }
        if (req.method() === 'PATCH') {
          rules.at(-1).code_owner_approval_required = body.code_owner_approval_required;
          return send(rules.at(-1));
        }
        if (req.method() === 'DELETE') {
          rules.pop();
          return send(null, 204);
        }
      }
      return send([]);
    });
    await page.goto(base + '/repository/77/settings');
    await click('button::-p-text(Add rule)');
    await click(select);
    await fill(search, 'bad//*');
    await visible(error);
    assert.match(await text(error), /Check the pattern/);
    await fill(search, '*-stable');
    await page.waitForFunction(() => document.body.innerText.includes('already exists'));
    await page.keyboard.press('Escape');
    await hidden(search);
    await choose('*');
    await click(save);
    await visible(dialog + ' [data-all-branches=true]');
    assert.match(await text(dialog), /All branches · 5/);
    await click(dialog + ' button::-p-text(Load more)');
    assert.match(await text(dialog + ' [data-affected-branches]'), /release\/mobile\/beta/);
    await screen('all-branches');
    await page.keyboard.press('Escape');
    await hidden(dialog);
    assert.equal(writes.length, 0);
    await choose(name);
    await click(save);
    await visible(dialog);
    assert.deepEqual((await text(dialog + ' [data-affected-branches]')).split('\n'), [
      'release/1',
      'release/mobile/beta',
    ]);
    assert.match(await text(dialog + ' [data-related-rules]'), /release\/1 · Inherited from group/);
    assert.match(await text(dialog + ' [data-related-rules]'), /\*-stable/);
    refs.push('release/new');
    await click(apply);
    await page.waitForFunction(() =>
      document.body.innerText.includes('Affected branches or overlapping rules changed'),
    );
    await page.waitForFunction(() =>
      document
        .querySelector('fieldset [data-affected-branches]')
        ?.innerText.includes('release/new'),
    );
    assert.equal(writes.length, 0);
    await page.setViewport({ width: 320, height: 680, hasTouch: true });
    await click(save);
    await visible(dialog);
    assert.ok(
      await page.$eval(
        dialog,
        (el) => el.scrollWidth === el.clientWidth && el.getBoundingClientRect().right <= innerWidth,
      ),
    );
    await screen('wildcard-mobile');
    await click(apply);
    await visible(edit);
    assert.deepEqual(writes[0].body, {
      name,
      merge_access_level: 0,
      push_access_level: 0,
      allow_force_push: false,
      unprotect_access_level: 40,
      code_owner_approval_required: false,
    });
    await click(edit);
    await click('input[name=code_owner_approval_required]');
    await click(save);
    await click(apply);
    await visible(edit);
    assert.deepEqual(writes[1], {
      method: 'PATCH',
      path: '/projects/77/protected_branches/release%2F%2A',
      body: { code_owner_approval_required: true },
    });
    await click(unprotect);
    await visible(dialog);
    assert.match(await text(dialog), /release\/new/);
    await screen('wildcard-delete-mobile');
    await click(apply);
    await hidden(edit);
    await visible('article');
    assert.equal(writes[2].method, 'DELETE');
    assert.equal(writes[2].path, writes[1].path);
    assert.equal(await page.$(error), null);
    assert.deepEqual(errors, []);
    console.log(
      'Wildcard branch protection preview, conflicts, changing matches, creation, edition and removal passed',
    );
  } catch (err) {
    console.error(
      page.url(),
      writes,
      errors,
      await page.evaluate(() => document.body.innerText.slice(-900)),
    );
    await screen('pattern-failed');
    throw err;
  } finally {
    await page.close();
  }
}
