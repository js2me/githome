import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, iid, projectId } from '../../discussion/fixture.mjs';
import { rulePath, rulesFixture, statePath } from './fixture.mjs';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--renderer-process-limit=2',
  ],
});
const base = process.env.BASE ?? 'http://localhost:1420';
const page = await browser.newPage();
const server = rulesFixture();
const { writes } = server;
const errors = [];
const dialog = 'dialog[open].approval-dialog';
const submit = dialog + ' button[type=submit]';
const close = '[data-rules-close]';
const reload = '[data-rules-refresh]';
const manage = '[data-rules-manage]';
const create = '[data-rule-create]';
const alert = dialog + ' [role=alert]';
const rule = (id) => '[data-approval-rule="' + id + '"]';
const edit = rule(1) + ' [data-rule-edit]';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const field = (name) => dialog + ' [name="' + name + '"]';
const fill = (name, value) => page.locator(field(name)).fill(value);
const read = (selector = dialog) => page.$eval(selector, (el) => el.innerText);
const disabled = async () =>
  assert.ok(await page.$eval(submit, (node) => node.disabled));
const screenshot = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/approval-' + name + '.webp',
    });
};
const fits = async () => {
  for (const selector of [
    dialog,
    dialog + ' .gh-dialog-body',
    dialog + ' footer',
  ]) {
    const bounds = await page.$eval(selector, (node) => [
      node.scrollWidth - node.clientWidth,
      node.getBoundingClientRect().right - innerWidth,
    ]);
    assert.ok(
      bounds.every((value) => value <= 1),
      selector + ' ' + bounds,
    );
  }
};
try {
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.setViewport({ width: 1320, height: 820 });
  await page.evaluateOnNewDocument((host) => {
    const locale=new URL(location.href).searchParams.get('testLocale')??'en';
    const account = {
      id: 'approval-rules-'+locale,
      gitlabUrl: 'https://' + host,
      gitToken: 'private-fixture',
      provider: 'gitlab',
    };
    localStorage.setItem('githome.language',locale);
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({ activeId: account.id, items: [account] }),
    );
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', server.handle);
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid);
  await click('header summary::-p-text(Actions)');
  await visible('header details[open]');
  assert.ok(
    !server.calls.includes(statePath) && !server.calls.includes(rulePath),
  );
  await click(
    'header details[open] ::-p-aria([name="Approval rules"][role="button"])',
  );
  await visible(manage);
  assert.equal(server.calls.filter((path) => path === statePath).length, 1);
  assert.ok(!server.calls.includes(rulePath));
  assert.match(await read(), /Required 4 · Remaining 2/);
  assert.match(await read(), /Inherited/);
  await click(rule(1) + ' summary');
  assert.match(await read(), /@jack/);
  assert.match(await read(), /@team\/platform/);
  await click(rule(4) + ' summary');
  assert.match(await read(), /hidden groups/);
  assert.doesNotMatch(
    await page.$eval(dialog, (el) => el.textContent),
    /do-not-leak|no\/leak/,
  );
  await screenshot('overview');
  await click(manage);
  await visible(create);
  assert.equal((await page.$$('[data-rule-edit]')).length, 1);
  assert.equal((await page.$$('[data-rule-delete]')).length, 1);
  assert.equal(
    server.calls.filter((path) => path.startsWith(rulePath + '/')).length,
    0,
  );

  await click(edit);
  await fill('name', 'UI review');
  await screenshot('editor');
  await page.keyboard.press('Escape');
  await visible('[data-rule-discard]');
  await click('[data-rule-discard]');
  await visible(edit);
  assert.equal(writes.length, 0);
  await click(edit);
  await fill('name', 'Changed');
  server.head = 'b'.repeat(40);
  await click(submit);
  await visible(alert);
  assert.equal(writes.length, 0);
  await gone(submit);
  server.head = 'a'.repeat(40);
  await click(close);
  await click(manage);
  await click(edit);
  await fill('name', 'UI review');
  await fill('required', '1');
  await disabled();
  await click(field('confirm'));
  await click(submit);
  await visible(manage);
  assert.deepEqual(writes, [
    {
      path: rulePath + '/1',
      method: 'PUT',
      body: {
        name: 'UI review',
        approvals_required: 1,
        user_ids: [22],
        group_ids: [9],
      },
    },
  ]);
  assert.match(await read(), /UI review/);
  await page.setViewport({ width: 320, height: 640 });
  await fits();
  await screenshot('mobile');
  await click(manage);
  await click(create);
  await disabled();
  await fill('name', 'QA');
  await fill('approver', 'ann');
  await visible('[data-approver-result="24"]');
  assert.equal(await page.$('[data-approver-result="21"]'), null);
  await click('[data-approver-result="24"]');
  await click('[data-rule-kind=group]');
  await fill('approver', 'platform');
  await click('[data-approver-result="9"]');
  await fits();
  await screenshot('picker');
  await click(submit);
  await visible(rule(6));
  assert.deepEqual(writes.at(-1), {
    path: rulePath,
    method: 'POST',
    body: { name: 'QA', approvals_required: 1, user_ids: [24], group_ids: [9] },
  });
  await click(manage);
  await visible(create);
  await click(rule(6) + ' summary');
  await click(rule(6) + ' [data-rule-delete]');
  await fill('confirmation', 'Wrong');
  await disabled();
  await fits();
  await screenshot('delete');
  await fill('confirmation', 'QA');
  await click(submit);
  await visible(manage);
  await gone(rule(6));
  assert.deepEqual(writes.at(-1), {
    path: rulePath + '/6',
    method: 'DELETE',
    body: undefined,
  });

  server.locked = true;
  await click(manage);
  await visible(alert);
  assert.equal(await page.$(create), null);
  server.locked = false;
  server.overwritten = false;
  await click(reload);
  await page.waitForFunction(
    (selector) =>
      document.querySelector(selector)?.innerText.includes('project defaults'),
    {},
    dialog,
  );
  assert.equal(await page.$(manage), null);
  server.licensed = false;
  await click(reload);
  await page.waitForFunction(
    (selector) =>
      document.querySelector(selector)?.innerText.includes('Premium'),
    {},
    dialog,
  );
  assert.equal(await page.$(manage), null);
  server.licensed = true;
  server.overwritten = true;
  await click(reload);
  await click(manage);
  await click(edit);
  await fill('name', 'Ambiguous');
  server.lost = true;
  await page.$eval(dialog + ' form', (form) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await visible(alert);
  await gone(submit);
  assert.match(await read(), /did not confirm/);
  assert.equal(writes.length, 4);
  server.lost=false;
  for (const [locale, actions, label] of [
    ['ru','Действия','Правила одобрения'],
    ['fr','Actions','Règles d’approbation'],
    ['zh-CN','操作','批准规则'],
  ]) {
    await page.goto(base+'/repository/'+projectId+'/merge-requests/'+iid+'?testLocale='+locale);
    await click('header summary::-p-text('+actions+')');
    await click('header details[open] ::-p-aria([name="'+label+'"][role="button"])');
    await visible(manage);
    await fits();
    await screenshot('mobile-'+locale);
    await click(manage);
    await visible(edit);
    await fits();
    await click(edit);
    await visible(submit);
    await fits();
    await screenshot('editor-'+locale);
  }
  assert.equal(writes.length,4);
  assert.deepEqual(errors, []);
  console.log(
    'MR approval rules, membership preservation, inherited settings, hidden groups, stale writes and 320px layout passed',
  );
} catch (error) {
  console.error((await read('body')).slice(-1200), errors, writes);
  await screenshot('failed');
  throw error;
} finally {
  await browser.close();
}
