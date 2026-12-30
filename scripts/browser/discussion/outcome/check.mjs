import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, projectId, iid } from '../fixture.mjs';
import { createOutcomeFixture, head } from './fixture.mjs';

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
const dialog = 'dialog.draft-review[open]';
const prompt = 'dialog.draft-confirm[open]';
const outcome = dialog + ' [data-draft-outcome]';
const summary = dialog + ' [data-draft-summary]';
const publish = dialog + ' [data-draft-publish-all]';
const status = dialog + ' footer [role=status]';
const alert = dialog + ' footer [role=alert]';
const text = 'Tests cover both variants.';
const published = ['publish', { ids: [1, 2], note: text }];
const variables = { projectPath: 'team/session', iid: String(iid) };
const click = (selector) => page.locator(selector).click();
const value = (selector) => page.$eval(selector, (el) => el.value);
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const gone = (selector) => page.waitForSelector(selector, { hidden: true });
const accept = () => click(prompt + ' footer button:last-child');
const shown = async (selector, key) => {
  await visible(selector);
  assert.equal(
    await page.$eval(selector, (node) => node.textContent.trim()),
    strings['draftReview.' + key],
  );
};
const screen = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/outcome-' + name + '.webp' });
};
const fits = async (selector) => {
  assert.ok(
    await page.$eval(
      selector,
      (node) =>
        node.getBoundingClientRect().left >= 0 &&
        node.getBoundingClientRect().right <= innerWidth &&
        node.scrollWidth <= node.clientWidth &&
        [...node.querySelectorAll('footer button,select,textarea')].every(
          (item) =>
            item.getBoundingClientRect().left >= 0 &&
            item.getBoundingClientRect().right <= innerWidth,
        ),
    ),
    selector,
  );
};
const open = async (mode) => {
  if (server) assert.deepEqual(server.errors, []);
  server = createOutcomeFixture();
  server.mode = mode;
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid);
  await click('[data-draft-review]');
  await visible(outcome + ':enabled');
  assert.equal(await value(outcome), 'comment');
  await page.waitForFunction(
    (selector) => [...document.querySelector(selector).options].every((o) => !o.disabled),
    {},
    outcome,
  );
};
const submit = async (kind) => {
  await page.select(outcome, kind);
  await page.locator(summary).fill(text);
  await click(publish);
  await visible(prompt);
  assert.match(await page.$eval(prompt, (node) => node.innerText), /cccccccc/);
};
try {
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('dialog', (d) => d.accept());
  await page.setViewport({ width: 1340, height: 840 });
  await page.evaluateOnNewDocument(
    (host, lang) => {
      const account = {
        // Each case models an independent server, including the offline cache.
        id: 'review-' + crypto.randomUUID(),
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
  await mockProxy(page, '*/git-proxy/' + host + '/*', (request) => server.handle(request));
  await open('approve');
  await page.select(outcome, 'approve');
  await page.locator(summary).fill('/approve');
  await visible(publish + ':disabled');
  await page.locator(summary).fill(text);
  await visible(publish + ':enabled');
  await screen('desktop');
  await click(publish);
  await visible(prompt);
  await page.keyboard.press('Escape');
  await gone(prompt);
  assert.equal(await value(outcome), 'approve');
  assert.deepEqual(server.writes, []);
  await click(publish);
  await visible(prompt);
  await screen('confirm');
  const count = server.verified;
  await accept();
  await Promise.race([
    server.ready.promise,
    visible(alert).then(() => {
      throw new Error('approval failed');
    }),
  ]);
  await visible(dialog + ' [data-draft-close]:disabled');
  await page.keyboard.press('Escape');
  assert.ok(await page.$(dialog));
  assert.ok(server.verified >= count + 2);
  assert.deepEqual(server.writes, [published, ['approve', { sha: head }]]);
  server.approving.resolve(true);
  await shown(status, 'approved');
  assert.equal(await page.$(publish), null);
  console.log(
    '✓ Approval pinned to the reviewed head, cancellation, quick commands and in-flight navigation',
  );

  await open('before');
  await submit('approve');
  server.head = 'e'.repeat(40);
  await accept();
  await shown(alert, 'revisionChanged');
  assert.deepEqual(server.writes, []);
  assert.equal(await value(summary), text);
  assert.equal(await value(outcome), 'approve');
  await click('[data-draft-refresh]');
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.value === 'comment',
    {},
    outcome,
  );
  assert.equal(await value(summary), text);
  console.log('✓ New commits before confirmation preserve all notes and the summary');

  await open('rights');
  await submit('requestChanges');
  server.mayApprove = false;
  await accept();
  await shown(alert, 'revisionChanged');
  assert.deepEqual(server.writes, []);
  assert.equal(await value(summary), text);
  assert.equal(server.drafts.length, 2);
  console.log('✓ Losing approval rights before publication keeps drafts private');

  for (const mode of ['after', 'reject', 'partial', 'ensure', 'assign', 'accessLost']) {
    await open(mode);
    const legacy = mode === 'ensure' || mode === 'assign';
    await submit(legacy || mode === 'accessLost' ? 'requestChanges' : 'approve');
    await accept();
    if (mode === 'partial') {
      await visible('[data-draft-warning]');
      assert.equal(await value(outcome), 'comment');
      assert.equal(await value(summary), '');
    } else {
      await shown(
        alert,
        mode === 'after' || mode === 'accessLost' ? 'decisionSkipped' : 'decisionFailed',
      );
      assert.equal(await page.$(publish), null);
      if (mode === 'after') await screen('changed');
    }
    const expected = legacy
      ? [
          ['single', 1],
          ['single', 2],
          ['summary', { body: text }],
        ]
      : [published];
    if (mode === 'reject') expected.push(['approve', { sha: head }]);
    if (mode === 'assign') expected.push(['assign', { ...variables, username: 'reviewer' }]);
    assert.deepEqual(server.writes, expected);
  }
  console.log(
    '✓ Partial publication, conflicts, pushes during publication and during reviewer assignment',
  );

  await page.setViewport({ width: 320, height: 620 });
  await open('request');
  await page.select(outcome, 'requestChanges');
  await page.locator(summary).fill(text);
  await fits(dialog);
  assert.ok(
    await page.$eval(
      summary,
      (field) =>
        field.getBoundingClientRect().bottom <=
        document.querySelector('.draft-review footer').getBoundingClientRect().top,
    ),
  );
  await screen('small');
  await click(publish);
  await visible(prompt);
  await fits(prompt);
  await screen('small-confirm');
  await accept();
  await shown(status, 'requested');
  assert.deepEqual(server.writes, [published, ['requestChanges', variables]]);
  assert.deepEqual(server.errors, []);
  assert.deepEqual(errors, []);
  console.log('✓ Change request, confirmed reviewer and 320px screen');
} catch (error) {
  console.error(server?.mode, server?.writes, server?.errors, errors);
  console.error(
    await page
      .evaluate(
        () =>
          document.querySelector('.draft-review')?.innerText ||
          document.body.innerText.slice(0, 950),
      )
      .catch(() => {}),
  );
  await screen('failed').catch(() => {});
  throw error;
} finally {
  server?.approving.resolve(false);
  await browser.close();
}
