import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, respond, state } from './settings-fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const outer = 'dialog.resource-dialog[open]';
const dialog = 'dialog.approval-settings[open]';
const entry = outer + ' [data-approval-settings]';
const field = (key) => dialog + ' [name=' + key + ']';
const author = field('allow_author_approval');
const committer = field('allow_committer_approval');
const reset = field('approval-reset');
const rules = dialog + ' [data-approval-tab=rules]';
const settings = dialog + ' [data-approval-tab=settings]';
const add = dialog + ' [data-approval-add]';
const review = dialog + ' .resource-policy-row';
const submit = dialog + ' button[type=submit]';
const back = dialog + ' [data-approval-back]';
const discard = dialog + ' [data-approval-discard]';
const refresh = dialog + ' [data-approval-refresh]';
const rule = (id) => dialog + ' [data-approval-id="' + id + '"]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/policy-mr-' + name + '.webp',
      type: 'webp',
      quality: 93,
    });
};
const launch = async () => {
  await click(entry);
  await visible(author);
};
const open = async (root = false) => {
  await click(
    root
      ? '.group-workspace button[aria-label="Manage group"]'
      : 'main header button[aria-haspopup=dialog]',
  );
  await visible(outer + ' [name=name]');
  if (
    await page.$eval(
      '.resource-nav-trigger',
      (el) => !!el.getClientRects().length,
    )
  )
    await click('.resource-nav-trigger');
  await click(outer + ' [data-section=merge]');
  await visible(entry);
};
const close = async () => {
  await click(back);
  await gone(dialog);
  await visible(entry);
};
const fits = async () => {
  for (const selector of [
    dialog,
    dialog + ' .gh-dialog-body',
    dialog + ' footer',
  ])
    assert.ok(
      await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth + 1),
      selector,
    );
};
const save = async () => {
  await click(submit);
  await visible(review);
  await click(submit);
  await gone(review);
  await visible(dialog + ' [role=status]');
};
const { writes } = state;
try {
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (modal) => {
    errors.push(modal.type());
    void modal.dismiss();
  });
  await page.setViewport({ width: 1260, height: 820 });
  await page.evaluateOnNewDocument((host) => {
    const account = {
      id: 'approval',
      provider: 'gitlab',
      gitToken: 'fixture',
      gitlabUrl: 'https://' + host,
    };
    if (!localStorage.getItem('githome.language'))
      localStorage.setItem('githome.language', 'en');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ items: [account], activeId: account.id }),
    );
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', respond);
  await page.goto(base);
  await click('.home-project-row');
  await open();
  const method = outer + ' [name=merge_method]';
  await page.select(method, 'ff');
  await launch();
  await visible(committer + ':checked:disabled');
  await visible(reset + '[value=all]:checked');
  await screen('settings');
  await click(author);
  await click(reset + '[value=owners]');
  const url = page.url();
  await page.evaluate(() => history.back());
  await visible(discard);
  assert.equal(page.url(), url);
  assert.equal(await page.$('dialog.resource-prompt[open]'), null);
  await page.keyboard.press('Escape');
  await visible(author + ':checked');
  await click(submit);
  await visible(review);
  await screen('confirm');
  state.project.allow_author_approval.locked = true;
  state.project.allow_author_approval.inherited_from = 'instance';
  await click(submit);
  await visible(dialog + ' [role=alert]');
  assert.deepEqual(writes, []);
  state.project.allow_author_approval.locked = false;
  state.project.allow_author_approval.inherited_from = null;
  await click(refresh);
  await click(discard);
  await visible(author + ':enabled');
  await click(author);
  await click(reset + '[value=owners]');
  await click(rules);
  await visible(rule(1));
  for (const id of [2, 3])
    assert.equal(await page.$(rule(id) + ' button'), null);
  assert.doesNotMatch(
    await page.$eval(rule(2), (el) => el.innerText),
    /Ada|Grace|ada|grace/,
  );
  await screen('rules');
  await click(add);
  await fill(field('rule-name'), 'Release bot');
  await page.select(field('approval-scope'), 'selected');
  await click(field('protected_branch_ids') + '[value="21"]');
  await fill(field('approver'), 'Ada');
  await click(dialog + ' [data-approval-candidate="1"]');
  await screen('editor');
  await save();
  await visible(rule(12));
  assert.deepEqual(writes.at(-1), [
    'POST',
    '/projects/77/approval_rules',
    {
      name: 'Release bot',
      approvals_required: 1,
      user_ids: [1],
      group_ids: [],
      applies_to_all_protected_branches: false,
      protected_branch_ids: [21],
    },
  ]);
  await click(settings);
  await visible(author + ':checked');
  await visible(reset + '[value=owners]:checked');
  state.gate = Promise.withResolvers();
  await click(submit);
  await visible(review);
  await click(submit);
  await visible(back + ':disabled');
  await page.keyboard.press('Escape');
  assert.ok(await page.$(dialog + '[data-blocking]'));
  state.gate.resolve();
  await visible(dialog + ' [role=status]');
  state.gate = undefined;
  assert.deepEqual(writes.at(-1), [
    'PUT',
    '/projects/77/merge_request_approval_setting',
    {
      allow_author_approval: false,
      retain_approvals_on_push: true,
      selective_code_owner_removals: true,
    },
  ]);
  await click(rules);
  await click(rule(12) + ' [data-rule-edit]');
  await page.select(field('approval-scope'), 'protected');
  await click(dialog + ' [data-kind=group]');
  await fill(field('approver'), 'research');
  await click(dialog + ' [data-approval-candidate="9"]');
  await fill(field('approvals_required'), '2');
  await save();
  assert.deepEqual(writes.at(-1), [
    'PUT',
    '/projects/77/approval_rules/12',
    {
      name: 'Release bot',
      approvals_required: 2,
      user_ids: [1],
      group_ids: [9],
      applies_to_all_protected_branches: true,
      protected_branch_ids: [],
    },
  ]);
  await click(rule(12) + ' [data-rule-delete]');
  await fill(field('confirm-rule'), 'wrong');
  await visible(submit + ':disabled');
  await fill(field('confirm-rule'), 'Release bot');
  await screen('delete');
  await click(submit);
  await visible(rule(1));
  await gone(rule(12));
  assert.deepEqual(writes.at(-1), [
    'DELETE',
    '/projects/77/approval_rules/12',
    {},
  ]);
  await close();
  assert.equal(await page.$eval(method, (el) => el.value), 'ff');
  await page.select(method, 'merge');
  state.allowed = false;
  await launch();
  await visible(author + ':disabled');
  await click(rules);
  await visible(rule(1));
  assert.equal(await page.$(rule(1) + ' button'), null);
  assert.equal(await page.$(add), null);
  await close();
  state.allowed = true;
  state.available = false;
  await click(entry);
  await visible(dialog + ' [role=alert]');
  assert.equal(await page.$(submit), null);
  await close();
  state.available = true;
  await click(outer + ' footer button');
  await gone(outer);
  assert.equal(writes.length, 4);
  console.log(
    '✓ Approval policies, concurrent lock, Back, nested drafts, write guard, project rule CRUD, permissions',
  );
  await page.goto(base + '/group/platform');
  await open(true);
  state.feature = false;
  await launch();
  assert.equal(await page.$(reset + '[value=owners]'), null);
  await click(rules);
  assert.equal(await page.$(add), null);
  await click(settings);
  await click(author);
  await click(reset + '[value=all]');
  await screen('group');
  await save();
  assert.deepEqual(writes.at(-1), [
    'PUT',
    '/groups/8/merge_request_approval_setting',
    {
      allow_author_approval: false,
      retain_approvals_on_push: false,
    },
  ]);
  state.feature = true;
  await click(refresh);
  await visible(author + ':checked');
  await click(rules);
  await visible(rule(4));
  assert.equal(await page.$(rule(4) + ' [data-rule-delete]'), null);
  await screen('group-rules');
  await click(add);
  assert.equal(await page.$(field('approval-scope')), null);
  await click(field('any_approver'));
  await fill(field('rule-name'), 'Required');
  await save();
  assert.deepEqual(writes.at(-1), [
    'POST',
    '/groups/8/approval_rules',
    {
      name: 'Required',
      approvals_required: 1,
      user_ids: [],
      group_ids: [],
    },
  ]);
  await click(rule(12) + ' [data-rule-edit]');
  await fill(field('approvals_required'), '3');
  await save();
  assert.deepEqual(writes.at(-1), [
    'PUT',
    '/groups/8/approval_rules/12',
    {
      name: 'Required',
      approvals_required: 3,
      user_ids: [],
      group_ids: [],
    },
  ]);
  await close();
  await click(outer + ' footer button');
  await gone(outer);
  console.log(
    '✓ Independent group settings, protected-only experimental rules and no unsupported deletion',
  );
  await page.setViewport({ width: 320, height: 658, hasTouch: true });
  for (const lang of ['ru', 'fr', 'zh-CN', 'en']) {
    await page.evaluate(
      (lang) => localStorage.setItem('githome.language', lang),
      lang,
    );
    await page.goto(base + '/repository/77');
    await open();
    await launch();
    await fits();
    await screen('settings-' + lang);
    await click(rules);
    await visible(rule(1));
    await fits();
    await screen('rules-' + lang);
    await click(rule(1) + ' [data-rule-edit]');
    await fill(field('rule-name'), 'A substantial change');
    await fits();
    await screen('editor-' + lang);
    await click(back);
    await visible(discard);
    await fits();
    await click(discard);
    await visible(rule(1));
    await close();
    await click(outer + ' footer button');
    await gone(outer);
  }
  assert.equal(writes.length, 7);
  assert.deepEqual(errors, []);
  console.log('✓ MR approval settings on a 320px screen in all four languages');
} catch (error) {
  console.error(
    page.url(),
    errors,
    writes,
    await page.evaluate(() =>
      [...document.querySelectorAll('dialog[open]')].map((el) =>
        el.innerText.slice(-1250),
      ),
    ),
  );
  await screen('failed');
  throw error;
} finally {
  await browser.close();
}
