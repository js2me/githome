import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, projectId, iid } from '../fixture.mjs';
import { createOutcomeFixture, head } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE ?? 'en';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const dialog = 'dialog.draft-review[open]';
const prompt = 'dialog.draft-confirm[open]';
const submit = dialog + ' [data-draft-publish-all]';
const summary = dialog + ' [data-draft-summary]';
const outcome = dialog + ' [data-draft-outcome]';
const all = dialog + ' [data-draft-select-all]';
const single = id => dialog + ' [data-draft-id="' + id + '"] [data-draft-select]';
const click = selector => page.locator(selector).click();
const visible = selector => page.waitForSelector(selector, { visible: true });
const accept = () => click(prompt + ' footer button:last-child');
const ids = () => page.$$eval(dialog + ' [data-draft-select]:checked', nodes =>
  nodes.map(node => Number(node.closest('li').dataset.draftId)));
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/selection-' + name + '-' + lang + '.webp' });
};
const fits = async (selector) => {
  assert.ok(await page.$eval(selector, (el) =>
    el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= innerWidth &&
    [el, ...el.querySelectorAll('.gh-dialog-body, button, select, textarea, li')].every(
      node => node.scrollWidth <= node.clientWidth + 1,
    ) && el.querySelector('footer').getBoundingClientRect().bottom < innerHeight
  ), selector);
};
const errors = [];
let server;
const text = 'Test both session variants.';
const open = async (mode, empty = false) => {
  if (server) assert.deepEqual(server.errors, []);
  server = createOutcomeFixture();
  server.mode = mode;
  if (empty) server.drafts.length = 0;
  else {
    server.drafts[0].note = 'For my eyes only.\n/approve';
    server.drafts[1].position = { new_path: 'src/features/session/session-state.ts', new_line: 202 };
  }
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid);
  if (empty) {
    await click('details:has([data-review-menu]) > summary');
    await click('[data-review-menu]');
  } else await click('[data-draft-review]');
  await visible(outcome + ':enabled');
  await visible(summary + ':enabled');
  if (!empty) await visible(all + ':checked:enabled');
};
const status = dialog + ' footer [role=status]';
const alert = dialog + ' footer [role=alert]';
try {
  page.setDefaultTimeout(18000);
  page.on('pageerror', error => errors.push(error.stack));
  page.on('dialog', d => d.accept());
  await page.setViewport({ width: 1300, height: 830 });
  await page.evaluateOnNewDocument((host, lang) => {
    const item = { id: crypto.randomUUID(), provider: 'gitlab', gitlabUrl: 'https://' + host, gitToken: 'fixture' };
    localStorage.setItem('githome.language', lang);
    localStorage.setItem('githome:connections', JSON.stringify({activeId: item.id, items: [item]}));
  }, host, lang);
  await mockProxy(page, '*/git-proxy/' + host + '/*', request => server.handle(request));
  await open('select');
  assert.ok(await page.$(outcome + ' option[value=approve]:disabled'));
  await click(single(1));
  assert.deepEqual(await ids(), [2]);
  assert.ok(await page.$(all + ':indeterminate'));
  assert.equal(await page.$(dialog + ' [data-draft-publish]'), null);
  await page.waitForSelector(outcome + ' option[value=approve]:enabled');
  await page.select(outcome, 'approve');
  await page.locator(summary).fill(text);
  await screen('desktop');
  await click(submit);
  await visible(prompt + ' [data-draft-retained]');
  assert.doesNotMatch(await page.$eval(prompt, node => node.innerText), /eyes only|\/approve/i);
  assert.match(await page.$eval(prompt + ' [data-draft-preview]', node => node.innerText), /session-state.ts:202/);
  assert.equal(await page.$(prompt + ' [data-draft-commands]'), null);
  await screen('confirm');
  await accept();
  await visible(status);
  assert.deepEqual(server.writes, [['publish', {ids:[2], note:text}], ['approve', {sha:head}]]);
  assert.deepEqual(await ids(), []);
  assert.equal(server.drafts.length, 1);
  assert.ok(await page.$(submit + ':disabled'));
  console.log('✓ Only selected drafts appear in the confirmation and are sent before approval');

  await open('legacy');
  await click(single(1));
  await page.locator(summary).fill(text);
  await click(submit);
  await accept();
  await visible(status);
  assert.deepEqual(server.writes, [['single',2],['summary',{body:text}]]);
  assert.deepEqual(await ids(), []);
  assert.equal(server.drafts[0].id, 1);
  console.log('✓ Legacy publication leaves the first draft private');

  await open('offline');
  await click(single(1));
  await page.locator(summary).fill(text);
  await click(submit);
  await accept();
  await visible(alert);
  assert.ok(await page.$(submit + ':disabled'));
  assert.equal(await page.$eval(summary, el => el.value), text);
  server.drafts.push({...server.drafts[0], id:3, note:'Another review'});
  await click('[data-draft-refresh]');
  await visible(single(3) + ':enabled');
  assert.deepEqual(await ids(), [2]);
  await click(submit);
  await visible(prompt);
  server.drafts[1].note = 'Changed elsewhere';
  await accept();
  await visible(alert);
  assert.deepEqual(server.writes, [['publish', {ids:[2], note:text}]]);
  await click('[data-draft-refresh]');
  await visible(single(2) + ':enabled:not(:checked)');
  assert.deepEqual(await ids(), []);
  assert.equal(await page.$eval(summary, el => el.value), text);
  console.log('✓ A failure or concurrent edit cannot add new or modified drafts to the selection');

  await open('concurrent');
  await click(single(1));
  await page.select(outcome, 'approve');
  await page.locator(summary).fill(text);
  await click(submit);
  await accept();
  await visible(alert);
  assert.deepEqual(server.writes, [['publish', {ids:[2], note:text}]]);
  assert.deepEqual(await ids(), []);
  assert.equal(await page.$eval(summary, el => el.value), '');
  console.log('✓ A changed retained draft blocks the decision and does not duplicate the summary');

  await page.setViewport({width:320,height:620});
  await open('summary');
  await click(all);
  assert.deepEqual(await ids(), []);
  assert.ok(await page.$(submit + ':disabled'));
  await page.locator(summary).fill(text);
  await fits(dialog);
  await screen('mobile');
  await click(submit);
  await visible(prompt + ' [data-draft-retained]');
  await fits(prompt);
  assert.equal(await page.$(prompt + ' [data-draft-preview]'), null);
  await screen('mobile-confirm');
  await accept();
  await visible(status);
  assert.deepEqual(server.writes, [['publish',{ids:[],note:text}]]);
  assert.equal(server.drafts.length, 2);
  assert.deepEqual(await ids(), []);

  await open('empty', true);
  assert.ok(await page.$(submit + ':disabled'));
  await page.locator(summary).fill(text);
  await page.select(outcome, 'requestChanges');
  await fits(dialog);
  await screen('mobile-empty');
  await click(submit);
  await visible(prompt);
  await fits(prompt);
  await accept();
  await visible(status);
  assert.deepEqual(server.writes, [
    ['publish',{ids:[], note:text}],
    ['requestChanges',{projectPath:'team/session', iid:String(iid)}],
  ]);
  assert.equal(await page.$(submit), null);
  assert.deepEqual(server.errors, []);
  assert.deepEqual(errors, []);
  console.log('✓ Summary-only review with or without pending drafts, including at 320px');
} catch (error) {
  console.error(server?.mode, server?.writes, server?.errors, errors,
    await page.evaluate(() => document.querySelector('dialog[open]')?.innerText || document.body.innerText.slice(0,800)).catch(() => {}));
  await screen('failed').catch(() => {});
  throw error;
} finally {
  await browser.close();
}
