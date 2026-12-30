import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { fixture, site } from './forks-fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const { state, handle } = fixture();
const errors = [];
const dialog = 'dialog.resource-dialog[open]';
const forks = 'dialog.project-forks[open]';
const sel = (key) => forks + ' [data-fork-' + key + ']';
const name = (key) => forks + ' [name=fork-' + key + ']';
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const click = (selector) => page.locator(selector).click();
const fill = (selector, value) => page.locator(selector).fill(value);
const text = (selector) => page.$eval(selector, (el) => el.innerText);
const waitValue = (selector, value) =>
  page.waitForFunction(
    (s, v) => document.querySelector(s)?.value === v,
    {},
    selector,
    value,
  );
const show = async (section) => {
  if (
    await page.$eval(
      '.resource-nav-trigger',
      (node) => !!node.getClientRects().length,
    )
  )
    await click('.resource-nav-trigger');
  await click(dialog + ' [data-section=' + section + ']');
};
const open = async (draft = false) => {
  await click('main header button[aria-haspopup=dialog]');
  await visible(dialog + ' [name=name]');
  if (draft) await fill(dialog + ' [name=name]', 'Draft portal');
  await show('actions');
  await click(dialog + ' [data-forks]');
  await visible(sel('counts'));
};
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/fork-' + name + '.webp',
      type: 'webp',
      quality: 90,
    });
};
const fits = async () => {
  for (const selector of [forks, forks + ' .gh-dialog-body', forks + ' footer'])
    assert.ok(
      await page.$eval(selector, (el) => el.scrollWidth <= el.clientWidth + 1),
      selector,
    );
};
try {
  page.setDefaultTimeout(24000);
  page.on('pageerror', (error) => errors.push(error.stack));
  page.on('dialog', (prompt) => {
    errors.push(prompt.type());
    void prompt.dismiss();
  });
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
  await mockProxy(page, '*/git-proxy/' + site + '/*', handle);
  await page.goto(base);
  await click('.home-project-row');
  await open(true);
  await visible(sel('id="81"'));
  await click(sel('more'));
  await visible(sel('id="82"'));
  await screen('list');
  await page.select(name('filter'), 'archived');
  await gone(sel('id="81"'));
  await visible(sel('id="82"'));
  await page.select(name('order'), 'name');
  await page.select(name('filter'), 'all');
  await fill(name('search'), 'anna');
  await visible(sel('id="81"'));
  await gone(sel('more'));
  assert.ok(
    state.requests.some(
      (params) =>
        params.search === 'anna' &&
        params.order_by === 'name' &&
        params.sort === 'asc',
    ),
  );
  await click(sel('branch'));
  const branch = forks + ' [name=target]';
  await fill(branch, 'feature/docs');
  await page.keyboard.press('Tab');
  await click(sel('submit'));
  await visible(sel('sync') + ':enabled');
  assert.ok(state.requests.some((params) => params.branch === 'feature/docs'));
  await click(sel('sync'));
  await visible(sel('submit'));
  await screen('sync');
  state.targetSha = 'd'.repeat(40);
  await click(sel('submit'));
  await visible(forks + ' [role=alert]');
  assert.deepEqual(state.writes, []);
  await click(sel('refresh'));
  await click(sel('sync') + ':enabled');
  const gate = (state.gate = {
    started: Promise.withResolvers(),
    wait: Promise.withResolvers(),
  });
  await click(sel('submit'));
  await gate.started.promise;
  await visible(sel('back') + ':disabled');
  const origin = page.url();
  await page.keyboard.press('Escape');
  await page.evaluate(() => history.back());
  await visible(sel('back') + ':disabled');
  assert.equal(page.url(), origin);
  assert.equal(await page.$('dialog.resource-prompt[open]'), null);
  gate.wait.resolve();
  await visible(sel('result'));
  assert.match(await text(sel('result')), /updating/);
  state.syncing = false;
  state.synced = true;
  state.targetSha = 'e'.repeat(40);
  await page.waitForFunction(
    (s) => document.querySelector(s)?.innerText.includes('Branch updated'),
    {},
    sel('result'),
  );
  assert.deepEqual(state.writes, [
    {
      method: 'graphql',
      input: { projectPath: 'platform/portal', targetBranch: 'main' },
    },
  ]);
  await gone(sel('sync'));
  console.log(
    '✓ Fork lookup, filters, branch selection, stale SHA, guarded async sync and result verification',
  );
  await click(sel('default'));
  await click(sel('submit'));
  await visible(sel('default'));
  assert.equal(state.self, true);
  assert.deepEqual(state.writes[1].body, { mr_default_target_self: true });
  await click(sel('detach'));
  await fill(name('confirm'), 'team/portal');
  await visible(sel('submit') + ':disabled');
  await fill(name('confirm'), 'platform/portal');
  await screen('detach');
  state.permission = false;
  await click(sel('submit'));
  await visible(forks + ' [role=alert]');
  assert.equal(state.writes.length, 2);
  await click(sel('refresh'));
  await visible(sel('counts'));
  assert.equal(await page.$(sel('detach')), null);
  state.permission = true;
  await click(sel('refresh'));
  await click(sel('detach'));
  await fill(name('confirm'), 'platform/portal');
  await click(sel('submit'));
  await visible(sel('link'));
  assert.equal(state.writes[2].method, 'DELETE');
  assert.equal(state.writes[2].path, '/projects/77/fork');
  assert.equal(state.writes[2].date, 'Wed, 30 Dec 2026 12:00:00 GMT');
  await click(sel('link'));
  await fill(name('source'), 'team/portal');
  await click(sel('submit'));
  await fill(name('confirm'), 'platform/portal');
  await click(sel('submit'));
  await visible(sel('counts'));
  assert.equal(state.writes[3].path, '/projects/77/fork/99');
  await click(sel('back'));
  await show('edit');
  await waitValue(dialog + ' [name=name]', 'Draft portal');
  await fill(dialog + ' [name=name]', 'Portal');
  await click(dialog + ' footer button');
  await gone(dialog);
  console.log(
    '✓ Fork defaults, permission loss, conditional unlink, relink and parent draft preservation',
  );
  state.self = false;
  for (const [query, id, branch] of [
    ['', '99', 'stable'],
    ['?target_branch=release', '77', 'release'],
  ]) {
    await page.goto(base + '/repository/77/merge-requests' + query);
    await click('main button[aria-label="New merge request"]');
    const composer = 'dialog.mr-management[open]';
    await visible(composer + ' [name=target]');
    await waitValue(composer + ' [name=targetProject]', id);
    await waitValue(composer + ' [name=target]', branch);
    await page.keyboard.press('Escape');
    await gone(composer);
  }
  await page.goto(base + '/repository/77');
  await open();
  await click(sel('back'));
  await click(dialog + ' [data-action=fork]');
  await fill(dialog + ' [name=branches]:enabled', 'feature/docs');
  await page.select(dialog + ' [name=mr_default_target_self]:enabled', 'true');
  await click(dialog + ' footer button[type=submit]');
  await visible(dialog + ' .resource-stack [role=status]');
  assert.equal(state.writes[4].body.branches, 'feature/docs');
  assert.equal(state.writes[4].body.mr_default_target_self, true);
  state.created.import_status = 'finished';
  await click(dialog + ' .resource-stack button');
  await page.waitForFunction(() =>
    location.pathname.includes('/repository/89'),
  );
  console.log(
    '✓ Effective upstream MR target, URL priority and pending fork creation',
  );
  state.synced = false;
  await page.setViewport({ width: 320, height: 620 });
  for (const lang of ['en', 'ru', 'fr', 'zh-CN']) {
    await page.evaluate(
      (lang) => localStorage.setItem('githome.language', lang),
      lang,
    );
    await page.goto(base + '/repository/77');
    await open();
    await visible(sel('id="81"'));
    await fits();
    await screen('list-' + lang);
    await click(sel('detach'));
    await visible(name('confirm'));
    await fits();
    await screen('detach-' + lang);
    await click(sel('back'));
    await click(sel('back'));
    await click(dialog + ' footer button');
    await gone(dialog);
  }
  assert.deepEqual(errors, []);
  console.log('✓ Forks on a 320px screen in four languages');
} catch (error) {
  await screen('failed').catch(() => {});
  console.error(
    errors,
    await page
      .evaluate(() => document.body.innerText.slice(-700))
      .catch(() => ''),
  );
  throw error;
} finally {
  await browser.close();
}
