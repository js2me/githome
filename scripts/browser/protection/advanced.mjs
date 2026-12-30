import assert from 'node:assert/strict';
import { mockProxy } from '../mock-proxy.mjs';

export async function checkProtectionOptions(browser, base) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(25000);
  const desktop = { width: 1310, height: 800, hasTouch: true };
  const mobile = { width: 320, height: 680, hasTouch: true };
  const screen = async (name) => {
    if (process.env.GITHOME_SCREENSHOTS)
      await page.screenshot({
        path: process.env.GITHOME_SCREENSHOTS + '/protection-' + name + '.webp',
      });
  };
  const fits = async (selector) =>
    assert.ok(
      await page.$eval(selector, (el) => {
        const box = el.getBoundingClientRect();
        return el.scrollWidth <= el.clientWidth && box.left >= 0 && box.right <= innerWidth;
      }),
      selector + ' fits',
    );
  const click = (selector) => page.locator(selector).click();
  const visible = (selector) => page.waitForSelector(selector, { visible: true });
  const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
  const text = (selector) => page.$eval(selector, (el) => el.innerText);
  const save = 'fieldset button.gh-btn-primary';
  const confirm = 'dialog.protection-confirm[open]';
  const apply = confirm + ' footer button:last-child';
  const owner = 'input[name=code_owner_approval_required]';
  const unprotect = '[data-access=unprotect_access_levels]';
  const push = '[data-access=push_access_levels]';
  const edit = 'article button[aria-label="Edit access"]';
  const roles = '[data-tab=roles]';
  const members = '[data-tab=members]';
  const keys = '[data-tab=keys]';
  const errorsAlert = '[role=alert]';
  const writes = [];
  const membersData = ['alex', 'ivan'].map((username, id) => ({
    id: id + 1,
    username,
    name: username,
    access_level: 40,
  }));
  const branch = 'stable/v1';
  let licensed = true;
  let ignoreOwners = false;
  let featureQuery;
  const special = { id: 342, access_level: 40, group_id: null, access_level_description: 'Group' };
  const custom = {
    id: 343,
    access_level: 40,
    member_role_id: 84,
    member_role_name: 'Release leads',
  };
  const inherited = {
    id: 81,
    name: branch,
    inherited: true,
    allow_force_push: false,
    merge_access_levels: [{ id: 80, access_level: 40 }],
    push_access_levels: [{ id: 89, access_level: 0 }],
    unprotect_access_levels: [],
    code_owner_approval_required: true,
  };
  const local = {
    ...inherited,
    id: 82,
    inherited: false,
    push_access_levels: [special, custom],
    unprotect_access_levels: [{ id: 21, access_level: 40 }],
    code_owner_approval_required: false,
  };
  try {
    await page.setViewport(desktop);
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('githome.language', 'en');
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({
          activeId: 'test',
          items: [
            {
              id: 'test',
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
      const path = decodeURIComponent(site.pathname.split('/api/v4').at(-1));
      const send = (data, status = 200) =>
        req.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
      if (path.endsWith('/api/graphql')) {
        const payload = JSON.parse(req.postData());
        if (payload.query.includes('BranchProtectionFeatures')) {
          featureQuery = payload;
          const result = { available: licensed };
          return send({
            data: { project: { owners: result, unprotect: result, members: result } },
          });
        }
        return send({ data: {} });
      }
      if (path === '/user') return send(membersData[0]);
      if (path === '/projects/77')
        return send({
          id: 77,
          name: 'Test',
          path_with_namespace: 'group/test',
          web_url: 'https://gitlab.example/group/test',
          permissions: { project_access: { access_level: 40 } },
        });
      if (path === '/projects/77/members/all') return send(membersData);
      if (path === '/projects/77/deploy_keys')
        return send([
          {
            id: 14,
            title: 'Build agent',
            can_push: true,
            key: 'DO-NOT-DISPLAY',
            fingerprint: 'PRIVATE-METADATA',
          },
          { id: 15, title: 'Read only', can_push: false },
          { id: 16, title: 'Expired', can_push: true, expires_at: '2020-01-01T00:00:00Z' },
        ]);
      if (path === '/projects/77/protected_branches' && req.method() === 'GET')
        return send([inherited, local]);
      if (path.startsWith('/projects/77/protected_branches')) {
        const body = JSON.parse(req.postData() || '{}');
        writes.push({ method: req.method(), path, body });
        for (const field of ['merge', 'push', 'unprotect']) {
          const key = field + '_access_levels';
          for (const entry of body['allowed_to_' + field] ?? []) {
            if (entry._destroy) local[key] = local[key].filter((item) => item.id !== entry.id);
            else local[key].push({ ...entry, id: 500 + local[key].length });
          }
        }
        if (!ignoreOwners && body.code_owner_approval_required !== undefined)
          local.code_owner_approval_required = body.code_owner_approval_required;
        return send(local);
      }
      return send([]);
    });
    await page.goto(base + '/repository/77/settings');
    await visible(edit);
    assert.equal(await page.$$eval('article', (nodes) => nodes.length), 2);
    assert.equal(await page.$('article:first-of-type button'), null);
    assert.match(await text('article:last-of-type'), /Release leads/);
    assert.match(await text('article:last-of-type'), /CODEOWNERS optional/);
    await screen('rules');
    await click(edit);
    await visible(unprotect);
    assert.equal(featureQuery.variables.project, 'group/test');
    assert.match(featureQuery.query, /UNPROTECTION_RESTRICTIONS/);
    await click(owner);
    await click(push);
    await click(roles);
    assert.equal(await page.$$eval('[role=dialog] button:disabled', (list) => list.length), 2);
    await click(keys);
    const key = 'button[data-key-id="14"]';
    await visible(key);
    assert.equal(await page.$('button[data-key-id="15"]'), null);
    assert.equal(await page.$('button[data-key-id="16"]'), null);
    assert.doesNotMatch(await page.content(), /DO-NOT-DISPLAY|PRIVATE-METADATA/);
    await click(key);
    await page.keyboard.press('Escape');
    await click(unprotect);
    assert.equal(await page.$(keys), null);
    await click(roles);
    await click('[role=dialog] button::-p-text(Maintainer+)');
    await page.keyboard.press('Escape');
    await visible(errorsAlert);
    assert.ok(await page.$eval(save, (b) => b.disabled));
    assert.doesNotMatch(await text(unprotect), /No one/);
    await click(unprotect);
    await click('[data-user-picker] button::-p-text(@ivan)');
    await page.keyboard.press('Escape');
    await click(save);
    await click(apply);
    await page.waitForFunction(() =>
      document.body.innerText.includes('before and after the change'),
    );
    assert.equal(writes.length, 0);
    await click(unprotect);
    await click('[data-user-picker] button::-p-text(@alex)');
    await page.keyboard.press('Escape');
    await screen('editor');
    await page.setViewport(mobile);
    await fits('fieldset');
    await page.$eval(push, (node) => node.scrollIntoView({ block: 'center' }));
    await click(push);
    await click(keys);
    await visible(key);
    await fits('[role=dialog]');
    await screen('keys-mobile');
    await page.keyboard.press('Escape');
    await click(save);
    await visible(confirm);
    await fits(confirm);
    assert.match(await text(confirm), /Build agent/);
    await screen('review-mobile');
    await page.keyboard.press('Escape');
    await hidden(confirm);
    assert.equal(writes.length, 0);
    assert.ok(await page.$eval(owner, (i) => i.checked));
    await click(save);
    await click(apply);
    await visible(edit);
    assert.deepEqual(writes, [
      {
        method: 'PATCH',
        path: '/projects/77/protected_branches/' + branch,
        body: {
          code_owner_approval_required: true,
          allowed_to_push: [{ deploy_key_id: 14 }],
          allowed_to_unprotect: [{ id: 21, _destroy: true }, { user_id: 2 }, { user_id: 1 }],
        },
      },
    ]);
    assert.equal(await page.$(errorsAlert), null);
    await fits('article:last-of-type');
    await screen('rules-mobile');
    await page.setViewport(desktop);
    await click(edit);
    await click(owner);
    await click(save);
    local.unprotect_access_levels[0].id++;
    await click(apply);
    await page.waitForFunction(() => document.body.innerText.includes('Branch or rule changed'));
    assert.equal(writes.length, 1);
    await click('fieldset button::-p-text(Cancel)');
    await click('button[aria-label="Refresh rules"]');
    await visible(edit + ':enabled');
    await click(edit);
    await click(owner);
    await click(save);
    ignoreOwners = true;
    await click(apply);
    await page.waitForFunction(() => document.body.innerText.includes('GitLab permissions differ'));
    assert.deepEqual(writes[1].body, { code_owner_approval_required: false });
    licensed = false;
    await click(edit);
    await visible(owner + ':disabled');
    assert.equal(await page.$(unprotect), null);
    await click(push);
    assert.equal(await page.$(members), null);
    await click(keys);
    await visible(key);
    assert.equal(writes.length, 2);
    assert.deepEqual(errors, []);
    console.log(
      'Branch protection review, licensed controls, lockout, stale permissions, keys and mobile checks passed',
    );
  } catch (error) {
    console.error(
      page.url(),
      writes,
      await page.evaluate(() => document.body.innerText.slice(-950)),
      errors,
    );
    await screen('options-failed');
    throw error;
  } finally {
    await page.close();
  }
}
