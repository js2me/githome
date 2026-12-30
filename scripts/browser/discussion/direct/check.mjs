import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, iid, mrApiPath, projectId } from '../fixture.mjs';
import { createOutcomeFixture, head } from '../outcome/fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE ?? 'en';
const strings = JSON.parse(
  await readFile(
    new URL('../../../../src/shared/lib/i18n/locales/' + lang + '.json', import.meta.url),
    'utf8',
  ),
);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
let server;
let fixture;
const dialog = 'dialog.draft-review[open]';
const prompt = 'dialog.draft-confirm[open]';
const replace = 'dialog.replace-approval[open]';
const outcome = dialog + ' [data-draft-outcome]:enabled';
const publish = dialog + ' [data-draft-publish-all]';
const approve = '[data-review-action="approve"]';
const request = '[data-review-action="requestChanges"]';
const published = ['publish', { ids: [1, 2] }];
const approved = ['approve', { sha: head }];
const requested = ['requestChanges', { projectPath: 'team/session', iid: String(iid) }];
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const escape = async (selector) => {
  await page.keyboard.press('Escape');
  await gone(selector);
};
const accept = (selector) => click(selector + ' footer button:last-child');
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/direct-' + name + '.webp' });
};
async function open(options = {}) {
  if (server) assert.deepEqual(server.errors, []);
  server = createOutcomeFixture();
  server.mode = 'request';
  server.mayApprove = !options.denied && !options.approved;
  if (options.empty) server.drafts.splice(0);
  fixture = options;
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid + (options.query ?? ''));
  await visible('.mr-review-actions[aria-busy=false] ' + request);
}

async function choose(selector, kind) {
  await click(selector + ':enabled');
  await visible(outcome);
  assert.equal(await page.$eval(outcome, (node) => node.value), kind);
  assert.equal(await page.$(prompt), null);
  assert.deepEqual(server.writes, []);
  await click(publish);
  await visible(prompt);
  assert.match(await page.$eval(prompt, (node) => node.innerText), /cccccccc/);
  assert.deepEqual(server.writes, []);
}
async function checkWarning(selector) {
  assert.ok(
    (await page.$eval(selector, (node) => node.innerText)).includes(strings['draftReview.replaceApproval']),
  );
}

try {
  page.setDefaultTimeout(18000);
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.setViewport({ width: 1376, height: 900 });
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        id: 'review-direct-' + crypto.randomUUID(),
        provider: 'gitlab',
        gitlabUrl: 'https://' + host,
        gitToken: 'fixture',
      };
      localStorage.setItem('githome.language', lang);
      localStorage.setItem(
        'githome:connections',
        JSON.stringify({ activeId: account.id, items: [account] }),
      );
    },
    host,
    lang,
  );
  await mockProxy(page, '*/git-proxy/' + host + '/*', (req) => {
    const path = new URL(req.url()).pathname.replace('/git-proxy/' + host, '');
    if (req.method() !== 'GET') return server.handle(req);
    if (path === mrApiPath + '/draft_notes' && fixture.failRead)
      return req.respond({ status: 500, body: '{}' });
    const extra =
      path === mrApiPath
        ? fixture.mr
        : path === mrApiPath + '/approvals' && fixture.approved
          ? {
              user_has_approved: true,
              approved_by: [{ user: { id: 21, name: 'Example Reviewer', username: 'reviewer' } }],
            }
          : undefined;
    if (!extra) return server.handle(req);
    return server.handle({
      ...req,
      respond: (res) =>
        req.respond({
          ...res,
          body: JSON.stringify({ ...JSON.parse(res.body), ...extra }),
        }),
    });
  });

  await open();
  await choose(approve, 'approve');
  await escape(prompt);
  await screen('approve');
  await escape(dialog);
  await click('[data-draft-review]');
  await visible(outcome);
  assert.equal(await page.$eval(outcome, (node) => node.value), 'comment');
  await escape(dialog);
  assert.deepEqual(server.writes, []);
  await choose(approve, 'approve');
  await accept(prompt);
  await visible(dialog + ' footer [role=status]');
  assert.deepEqual(server.writes, [published, approved]);
  console.log('✓ Pending drafts require confirmation, cancellation clears the choice and sends nothing');

  await open({ empty: true });
  server.drafts.push(...createOutcomeFixture().drafts);
  await choose(request, 'requestChanges');
  server.head = 'e'.repeat(40);
  await accept(prompt);
  await visible(dialog + ' footer [role=alert]');
  assert.deepEqual(server.writes, []);
  assert.equal(server.drafts.length, 2);
  console.log(
    '✓ Drafts created in another client are shown and a push before confirmation leaves them private',
  );

  await open({ empty: true });
  fixture.failRead = true;
  await click(approve + ':enabled');
  await visible(dialog + ' footer [role=alert]');
  assert.deepEqual(server.writes, []);
  await open({ empty: true });
  await click(approve + ':enabled');
  await visible('.mr-review-actions[aria-busy=false] ' + approve);
  assert.deepEqual(server.writes, [approved]);
  assert.equal(await page.$(dialog), null);
  console.log('✓ Direct approval uses the exact SHA only after a successful empty draft check');

  for (const mr of [{ diff_refs: null }, { rebase_in_progress: true }, { sha: 'd'.repeat(40) }]) {
    await open({ mr });
    await visible(approve + ':disabled');
    await visible(request + ':disabled');
    assert.deepEqual(server.writes, []);
  }
  await open({ mr: { author: { id: 21, name: 'Example Reviewer', username: 'reviewer' } } });
  await visible(request + ':disabled');
  await open({ denied: true });
  await visible(request + ':disabled');
  assert.equal(await page.$(approve), null);
  await open({ query: '?commit=' + head });
  await visible('[data-open-latest-version]');
  await visible(approve + ':disabled');
  await visible(request + ':disabled');
  await click('[data-open-latest-version]');
  await visible(approve + ':enabled');
  await visible(request + ':enabled');
  assert.deepEqual(server.writes, []);
  console.log(
    '✓ No review on a commit, stale or missing refs, rebasing, denied rights or own change requests',
  );

  await page.setViewport({ width: 320, height: 660 });
  await open({ empty: true, approved: true });
  await visible(request + ':enabled');
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.$$eval(
      '.mr-review-actions button',
      (buttons) =>
        buttons.length === 2 &&
        buttons.every((button) => {
          const label = button.querySelector('span');
          return (
            label.scrollWidth <= label.clientWidth &&
            button.clientWidth >= button.scrollWidth &&
            button.getBoundingClientRect().height >= 40 &&
            button.getBoundingClientRect().right <= innerWidth
          );
        }),
    ),
  );
  await screen('mobile');
  await click(request + ':enabled');
  await visible(replace);
  await checkWarning(replace);
  await screen('replace');
  await escape(replace);
  assert.deepEqual(server.writes, []);
  await click(request + ':enabled');
  await visible(replace);
  await accept(replace);
  await visible('.mr-review-actions[aria-busy=false] ' + request);
  assert.deepEqual(server.writes, [requested]);
  await open({ approved: true });
  await choose(request, 'requestChanges');
  await checkWarning(prompt);
  await screen('replace-drafts');
  await accept(prompt);
  await visible(dialog + ' footer [role=status]');
  assert.deepEqual(server.writes, [published, requested]);
  assert.deepEqual(server.errors, []);
  assert.deepEqual(errors, []);
  console.log('✓ Changing an existing approval has an explicit warning with or without drafts at 320px');
} catch (error) {
  console.error(fixture, server?.errors, server?.writes, errors);
  console.error(await page.evaluate(() => document.body.innerText.slice(0, 1750)).catch(() => {}));
  await screen('failed').catch(() => {});
  throw error;
} finally {
  await browser.close();
}
