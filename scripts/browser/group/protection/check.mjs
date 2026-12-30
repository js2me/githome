import assert from 'node:assert/strict';
import { checkGroup } from '../session.mjs';

const group = {
  id: 8,
  name: 'Platform',
  path: 'platform',
  full_path: 'platform',
  parent_id: null,
  visibility: 'private',
  description: 'Platform engineering',
  default_branch: 'main',
  project_creation_level: 'maintainer',
  default_branch_protection_defaults: {
    allowed_to_push: [{ access_level: 40 }],
    allowed_to_merge: [{ access_level: 40 }],
  },
  require_sha_for_merge: true,
};
const base = '/groups/8/protected_branches';
const rule = (id, name) => ({
  id,
  name,
  push_access_levels: [{ id: 1, access_level: 0 }],
  merge_access_levels: [{ id: 2, access_level: 40 }],
  unprotect_access_levels: [{ id: 3, access_level: 40 }],
  allow_force_push: false,
  code_owner_approval_required: false,
});
const rules = [
  { ...rule(1, 'main'), code_owner_approval_required: true },
  { ...rule(2, '*-stable'), merge_access_levels: [{ id: 13, member_role_id: 20 }] },
  { ...rule(3, 'production/*'), push_access_levels: [{ id: 7, member_role_id: 99 }] },
];
let unavailable = false;
let skip = false;
let nextId = 100;
const override = ({ path, method, writes }) => {
  if (path === '/version') return { data: { version: '19.7.1-ee' } };
  if (path === '/member_roles')
    return {
      data: [
        { id: 20, group_id: 8, name: 'Release manager', base_access_level: 30 },
        { id: 21, group_id: null, name: 'Platform QA', base_access_level: 20 },
        { id: 22, group_id: 44, name: 'Other team', base_access_level: 30 },
      ],
    };
  if (path !== base && !path.startsWith(base + '/')) return;
  if (unavailable) return { data: { message: 'Protected branches unavailable' }, status: 404 };
  if (method === 'GET') return { data: rules };
  const body = writes.at(-1)[2];
  const index = rules.findIndex((item) => item.name === path.slice(base.length + 1));
  if (method === 'DELETE') {
    if (index !== -1 && !skip) rules.splice(index, 1);
    return { status: 204, data: undefined };
  }
  const target = method === 'POST' ? rule(44, body.name) : rules[index];
  if (method === 'POST') rules.push(target);
  if (!target) return { status: 404, data: {} };
  if (!skip) {
    for (const field of ['merge', 'push', 'unprotect']) {
      const key = field + '_access_levels';
      if (!body['allowed_to_' + field]) continue;
      if (method === 'POST') target[key] = [];
      for (const entry of body['allowed_to_' + field]) {
        if (entry._destroy) target[key] = target[key].filter((item) => item.id !== entry.id);
        else target[key].push({ id: nextId++, ...entry });
      }
    }
    for (const flag of ['allow_force_push', 'code_owner_approval_required'])
      if (flag in body) target[flag] = body[flag];
  }
  return { data: target };
};

await checkGroup(
  { group, prefix: 'group-rules', override },
  async ({
    page,
    state,
    writes,
    strings,
    dialog,
    prompt,
    visible,
    gone,
    click,
    message,
    section,
    screen,
    accept,
    open,
    close,
    fits,
  }) => {
    const name = '[data-group-rule-name]';
    const refresh = '[data-refresh-group-rules]';
    const add = '[data-new-group-rule]';
    const save = '[data-group-rule-save]';
    const back = '[data-group-rule-back]';
    const search = '[data-search-group-rules]';
    const row = (name) => '[data-group-rule="' + name + '"]';
    const level = (action, level) =>
      '[data-group-grants="' + action + '_access_levels"] [data-group-level="' + level + '"]';
    const custom = '[data-group-grants=push_access_levels]';
    const select = async () => {
      await open();
      await section('groupProtection');
      await visible(refresh);
    };
    const cancel = async () => {
      await page.keyboard.press('Escape');
      await gone(prompt);
    };
    const disabled = (selector) => page.$eval(selector, (el) => el.disabled);
    const checked = (selector) => page.$eval(selector, (el) => el.checked);
    const alert = '.group-protection [role=alert]';
    const status = '.group-protection [role=status]';
    const edit = (entry) => click(row(entry) + ' [data-edit-group-rule]');
    const remove = (entry) => click(row(entry) + ' [data-delete-group-rule]');
    const flag = (name) => '[data-rule-flag=' + name + ']';
    const saved = async () => {
      await visible(status);
      assert.equal(await message(status), strings['management.saved']);
    };

    await select();
    await visible(add);
    assert.match(await message(row('*-stable')), /Release manager/);
    assert.equal(await page.$(row('production/*') + ' button'), null);
    await screen('desktop');
    await page.locator(search).fill('STABLE');
    assert.equal(await page.$$eval('[data-group-rule]', (rows) => rows.length), 1);
    await page.locator(search).fill('');
    await click(add);
    await visible(name + ':focus');
    assert.equal(await disabled(save), true);
    await page.keyboard.type('main');
    await visible(alert);
    assert.equal(await message(alert), strings['protection.duplicate']);
    await page.locator(name).fill('bad..ref');
    assert.equal(await message(alert), strings['groupRules.invalid']);
    await page.locator(name).fill('release/*');
    await gone(alert);
    assert.equal(await disabled(save), false);
    await click(level('unprotect', 40));
    assert.equal(await disabled(save), true);
    assert.equal(await message(alert), strings['groupRules.retained']);
    await click(level('unprotect', 40));
    await click(level('push', 30));
    assert.equal(await checked(level('push', 0)), false);
    assert.equal(await checked(level('push', 30)), true);
    await visible(level('push', 30) + ':focus');
    await click(level('push', 0));
    assert.equal(await checked(level('push', 30)), false);
    assert.equal(await checked(level('push', 0)), true);
    await click(custom + ' summary');
    assert.equal(await page.$('[data-custom-role="22"]'), null);
    await click(custom + ' [data-custom-role="20"]');
    await click(flag('code_owner_approval_required'));
    await screen('editor');
    await section('edit');
    await visible(prompt);
    assert.ok((await message(prompt)).includes(strings['management.discardTitle']));
    await cancel();
    assert.equal(await page.$eval(name, (el) => el.value), 'release/*');
    await click(save);
    await visible(prompt);
    const preview = await message(prompt);
    for (const part of ['release/*', '*-stable', 'Release manager', strings['protection.overlap']])
      assert.ok(preview.includes(part), part);
    await screen('confirm');
    await cancel();
    assert.deepEqual(writes, []);
    await click(save);
    await accept();
    await saved();
    assert.deepEqual(writes, [
      [
        'POST',
        base,
        {
          name: 'release/*',
          allowed_to_merge: [{ access_level: 40 }],
          allowed_to_unprotect: [{ access_level: 40 }],
          allowed_to_push: [{ member_role_id: 20 }],
          code_owner_approval_required: true,
          allow_force_push: false,
        },
      ],
    ]);
    await edit('release/*');
    assert.ok(await page.$eval(name, (el) => el.readOnly));
    assert.equal(await disabled(save), true);
    await click(level('push', 0));
    await click(save);
    await accept();
    await saved();
    assert.deepEqual(writes[1], [
      'PATCH',
      base + '/release/*',
      { allowed_to_push: [{ id: 101, _destroy: true }, { access_level: 0 }] },
    ]);
    await edit('release/*');
    await click(flag('allow_force_push'));
    await click(save);
    await visible(prompt);
    assert.ok((await message(prompt)).includes(strings['groupRules.forceRisk']));
    rules[1].allow_force_push = true;
    await accept();
    await visible(alert);
    assert.equal(await message(alert), strings['groupRules.changed']);
    assert.equal(await disabled(save), true);
    assert.equal(writes.length, 2);
    await click(back);
    await accept();
    await click(refresh);
    await visible(add);
    await remove('release/*');
    await visible(prompt);
    state.allowed = false;
    await accept();
    await visible(alert);
    assert.equal(writes.length, 2);
    state.allowed = true;
    await click(refresh);
    await visible(add);
    await remove('release/*');
    await visible(prompt);
    await cancel();
    assert.equal(writes.length, 2);
    await remove('release/*');
    await accept();
    await visible(status);
    assert.equal(await message(status), strings['groupRules.removed']);
    await gone(row('release/*'));
    assert.deepEqual(writes[2], ['DELETE', base + '/release/*', {}]);
    await close();
    console.log(
      '✓ Group branch protection, custom roles, selective updates, overlaps, revoked access and deletion',
    );
    await page.setViewport({ width: 320, height: 650 });
    await select();
    await visible(add);
    await fits();
    await screen('mobile');
    await edit('main');
    await fits();
    await click(flag('code_owner_approval_required'));
    await click(save);
    await visible(prompt);
    await fits();
    await screen('mobile-confirm');
    skip = true;
    await accept();
    await visible(alert);
    assert.equal(await message(alert), strings['protection.mismatch']);
    assert.equal(writes.length, 4);
    await click(add);
    await page.locator(name).fill('*');
    await click(save);
    await visible(prompt);
    assert.ok((await message(prompt)).includes(strings['groupRules.all']));
    await cancel();
    await click(back);
    await accept();
    await visible(add);
    unavailable = true;
    await click(refresh);
    await page.waitForFunction(
      (phrase) => document.querySelector('.group-protection')?.textContent.includes(phrase),
      {},
      strings['groupRules.noAccess'],
    );
    assert.equal(await page.$(add), null);
    await close();
    state.allowed = false;
    await open();
    assert.equal(await page.$(dialog + ' [data-section=groupProtection]'), null);
    assert.equal(writes.length, 4);
    await close();
    console.log(
      '✓ Group protection at 320px, ignored server fields, unavailable features and read-only accounts',
    );
  },
);
