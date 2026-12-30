import assert from 'node:assert/strict';
import { head } from './fixture.mjs';

const testId = id => '[data-testid="mr-suggestions-' + id + '"]';
const open = testId('open');
const dialog = testId('dialog');
const apply = testId('apply');
const message = testId('message');
const cancel = testId('cancel');
const refresh = testId('refresh');
const item = id => '[data-testid="mr-suggestion-' + id + '"]';
const alert = dialog + ' [role=alert]';
const confirm = 'dialog[open]:not(' + dialog + ')';

export async function checkApplication({ page, server, screen, url }) {
  const click = selector => page.locator(selector).click();
  const visible = selector => page.waitForSelector(selector, { visible: true });
  const gone = selector => page.waitForSelector(selector, { hidden: true });
  const expectAlert = async pattern => {
    await visible(alert);
    assert.match(await page.$eval(alert, el => el.innerText), pattern);
  };
  const value = () => page.$eval(message, el => el.value);
  const disabled = selector => page.$eval(selector, el => el.disabled);
  const checked = id => page.$eval(item(id), el => el.checked);
  const blocksReload = () =>
    page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  const hasName = async selector => {
    const root = await visible(selector);
    const info = await page.accessibility.snapshot({ root, interestingOnly: false });
    assert.ok(info?.name?.trim(), 'Missing accessible name for ' + selector);
  };
  const fits = async selector => assert.ok(await page.$eval(selector, el => {
    const box = el.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 &&
      box.bottom <= innerHeight && el.scrollWidth <= el.clientWidth;
  }), selector + ' should fit the viewport');
  const close = async () => {
    await click(cancel);
    await gone(dialog);
  };
  const reload = async () => {
    await click(refresh);
    await gone(alert);
    await visible(item(1) + ':enabled');
    assert.ok(!(await checked(1)), 'A fresh review must require a new selection');
  };
  const success = () => page.waitForFunction(selector =>
    [...document.querySelectorAll(selector)].some(el => el.innerText.includes('GitLab applied')),
    {}, dialog + ' [role=status]');
  const { puts } = server;
  await click(open);
  await visible(dialog);
  for (const selector of [dialog, item(1), message, apply, cancel]) await hasName(selector);
  assert.ok(await disabled(apply));
  for (const id of [5, 6]) assert.ok(await disabled(item(id)));
  await page.focus(item(2));
  await page.keyboard.press('Space');
  assert.ok(await checked(2));
  assert.ok(!(await disabled(apply)));
  await click(item(3));
  await expectAlert(/same lines/);
  assert.ok(await disabled(apply));
  assert.ok((await checked(2)) && (await checked(3)));
  await screen('mr-suggestions-overlap');
  await click(item(3));
  await gone(alert);
  await close();
  assert.ok(await page.$eval(open, el => document.activeElement === el));
  assert.equal(puts.length, 0);

  // Enter from an inline note. Escaping the discard prompt must keep the message.
  await click('[data-suggestions-for-note="101"]');
  await visible(dialog);
  assert.ok(await checked(1));
  assert.ok(!(await checked(2)));
  const singleMessage = 'Log only the session identifier';
  await page.locator(message).fill(singleMessage);
  assert.ok(await blocksReload());
  await page.keyboard.press('Escape');
  await visible(confirm);
  await page.keyboard.press('Escape');
  await gone(confirm);
  assert.equal(await value(), singleMessage);
  await click(cancel);
  await click(confirm + ' footer button:last-child');
  await gone(dialog);
  assert.ok(!(await blocksReload()));
  assert.equal(puts.length, 0);

  // Model an edit to a suggestion in another tab between the UI and the commit.
  await click(open);
  await visible(item(1));
  assert.equal(await value(), '');
  assert.ok(!(await checked(1)));
  await click(item(1));
  const original = server.suggestion(1).to_content;
  server.suggestion(1).to_content = '  logSomethingElse();\n';
  await click(apply);
  await expectAlert(/have changed/);
  assert.equal(puts.length, 0);
  server.suggestion(1).to_content = original;
  await reload();

  for (const stale of [{ branchHead: 'd'.repeat(40) }, { canPush: false }]) {
    await click(item(1));
    Object.assign(server, stale);
    await click(apply);
    await expectAlert(stale.canPush === false ? /permission/ : /have changed/);
    assert.equal(puts.length, 0);
    Object.assign(server, { branchHead: head, canPush: true });
    await reload();
  }

  // A rejected commit should not discard the user's message or silently retry.
  await click(item(1));
  await page.locator(message).fill(singleMessage);
  server.rejectNext = true;
  await click(apply);
  await expectAlert(/GitLab rejected/);
  const single = { path: '/api/v4/suggestions/1/apply', body: { commit_message: singleMessage } };
  assert.deepEqual(puts, [single]);
  assert.equal(await value(), singleMessage);
  await reload();
  assert.equal(await value(), singleMessage);
  await click(item(1));
  await click(apply);
  await success();
  assert.deepEqual(puts, [single, single]);
  assert.ok(await disabled(item(1)));
  await close();

  await click(open);
  await visible(item(1) + ':disabled');
  await click(item(2));
  await click(item(4));
  const batchMessage = 'Use the preferred name\n\nPass the session to the profile view.';
  await page.locator(message).fill(batchMessage);
  await screen('mr-suggestions');
  await page.setViewport({ width: 320, height: 670 });
  await fits(dialog);
  await fits(dialog + ' .gh-dialog-body');
  await fits(apply);
  await fits(cancel);
  await screen('mr-suggestions-small');

  server.delay = Promise.withResolvers();
  const pending = page.waitForRequest(request =>
    request.method() === 'PUT' && request.url().endsWith('/suggestions/batch_apply'));
  await click(apply);
  await pending;
  assert.ok(await blocksReload());
  await page.keyboard.press('Escape');
  assert.ok(await disabled(apply));
  assert.ok(await disabled(cancel));
  server.delay.resolve();
  await success();
  assert.ok(!(await blocksReload()));
  assert.deepEqual(puts, [single, single, {
    path: '/api/v4/suggestions/batch_apply', body: { ids: [2, 4], commit_message: batchMessage },
  }]);
  for (const id of [1, 2, 4]) assert.ok(await disabled(item(id)));
  assert.equal(server.suggestion(3).applied, false);
  await close();

  await page.setViewport({ width: 1340, height: 840 });
  await page.goto(url + '?version=40');
  await click(open);
  await expectAlert(/latest diff/);
  assert.ok(await disabled(item(3)));
  assert.ok(await disabled(apply));
  await close();
  assert.equal(puts.length, 3);

  // GitLab may have accepted the commit before the response was lost.
  await page.goto(url);
  await click(open);
  await page.setViewport({ width: 320, height: 670 });
  await fits(dialog);
  await fits(refresh);
  await click(item(3));
  server.loseResponse = true;
  await click(apply);
  await expectAlert(/Could not confirm/);
  await fits(alert);
  assert.ok(await disabled(apply));
  assert.equal(puts.length, 4);
  assert.deepEqual(puts.at(-1), { path: '/api/v4/suggestions/3/apply', body: {} });
  await close();
  await page.setViewport({ width: 1340, height: 840 });
  await click(open);
  await expectAlert(/Could not confirm/);
  assert.ok(await disabled(apply));
  await click(refresh);
  await gone(alert);
  await visible(item(3) + ':disabled');
  assert.equal(puts.length, 4);
  await close();
}
