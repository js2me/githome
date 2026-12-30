import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, iid, projectId } from '../fixture.mjs';
import { createVersionsFixture, heads, secondHost } from './fixture.mjs';
import { checkDrafts } from './drafts.mjs';

const submit = '[data-push-dialog][open] button[type=submit]';
const from = 'select[data-compare-side=from]';
const to = 'select[data-compare-side=to]';
const filter = '[data-hide-whitespace]';
const spacing = '.git-diff-file[data-nav-path="src/spacing.ts"]';
const patch = '.git-diff-file[data-nav-path="src/refresh.ts"]';
const writing = '.git-diff-comment-button, .git-diff-discussion, [data-diff-review-toggle]';

export async function checkReviewVersions({ browser, base, check }) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const server = createVersionsFixture();
  const errors = [];
  let step = 'open the MR';
  const url = base + '/repository/' + projectId + '/merge-requests/' + iid;
  const visit = async (query = '') => page.goto(url + query, { waitUntil: 'domcontentloaded' });
  const screen = async (name) => {
    if (process.env.GITHOME_SCREENSHOTS)
      await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/' + name + '.webp' });
  };
  const click = async (selector) => {
    const node = await page.waitForSelector(selector, { visible: true });
    await node.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.locator(selector).click();
  };
  const actions = (enabled) =>
    page.waitForFunction(
      (enabled) => {
        const buttons = [...document.querySelectorAll('.mr-review-actions button, button.mr-merge-action')];
        return buttons.length === 3 && buttons.every((button) => button.disabled !== enabled);
      },
      {},
      enabled,
    );
  const expectFiltered = async () => {
    await page.waitForSelector(patch);
    await page.waitForSelector(spacing, { hidden: true });
    await page.waitForFunction(() =>
      document.querySelector('[data-mr-diff-hint]')?.innerText.includes('Hidden files: 1'),
    );
    assert.equal(await page.$eval(filter, (el) => el.checked), true);
    assert.equal(new URL(page.url()).searchParams.get('w'), '1');
  };
  try {
    page.setDefaultTimeout(25000);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewport({ width: 1280, height: 800 });
    await mockProxy(page, '*/git-proxy/*', server.handle);
    await page.evaluateOnNewDocument(
      (hosts) => {
        if (window !== window.top || location.origin === 'null') return;
        localStorage.setItem('githome.language', 'en');
        if (!localStorage.getItem('githome:connections')) {
          const items = hosts.map((hostname, index) => ({
            id: index ? 'secondary' : 'primary',
            provider: 'gitlab',
            gitToken: 'fixture-' + index,
            gitlabUrl: 'https://' + hostname,
          }));
          localStorage.setItem('githome:connections', JSON.stringify({ items, activeId: 'primary' }));
        }
      },
      [host, secondHost],
    );
    await visit();
    step = 'choose two different pushes';
    await click('[data-compare-pushes]');
    await page.waitForSelector(submit, { visible: true });
    assert.equal(await page.$eval(from, (el) => el.value), '40');
    assert.equal(await page.$eval(to, (el) => el.value), '41');
    await screen('mr-compare-pushes');
    await page.select(from, '41');
    assert.equal(await page.$eval(submit, (el) => el.disabled), true);
    await page.select(from, '40');
    await click(submit);
    step = 'compare the two head SHAs in the fork';
    await page.waitForSelector(spacing);
    const params = new URL(page.url()).searchParams;
    assert.equal(params.get('version'), '41');
    assert.equal(params.get('fromVersion'), '40');
    const { path, query } = server.comparisons[0];
    assert.equal(path, '/api/v4/projects/88/repository/compare');
    assert.deepEqual([query.from, query.to, query.straight], [heads.older, heads.current, 'true']);
    await actions(false);
    assert.equal(await page.$(writing), null);
    await screen('mr-compare-patch');
    check(
      'Push comparison uses the two version tips in the fork and disables actions on the current MR',
      true,
    );

    step = 'limit a draft publication to comments during a comparison';
    await click('[data-draft-review]');
    await page.waitForSelector('dialog.draft-review[open] [data-draft-summary]', { visible: true });
    assert.equal(await page.$('[data-draft-outcome]'), null);
    assert.equal(await page.$eval('[data-draft-publish-all]', (button) => button.disabled), false);
    await screen('mr-compare-comments-only');
    await click('[data-draft-close]');
    await page.waitForSelector('dialog.draft-review[open]', { hidden: true });
    check(
      'A draft can be published as a comment during a comparison without approving or requesting changes on the live head',
      true,
    );

    step = 'toggle whitespace filtering and preserve the selection on back, forward and reload';
    await click(filter);
    await expectFiltered();
    await page.goBack();
    await page.waitForSelector(spacing);
    assert.equal(new URL(page.url()).searchParams.has('w'), false);
    await page.goForward();
    await expectFiltered();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expectFiltered();
    await page.$eval(patch, (el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForFunction(() =>
      document.querySelector('.git-diff')?.innerText.includes('refreshSession'),
    );
    await screen('mr-compare-filtered');
    await click('[data-exit-comparison]');
    await actions(true);
    assert.equal(new URL(page.url()).searchParams.has('fromVersion'), false);
    assert.equal(new URL(page.url()).searchParams.has('version'), false);
    await page.waitForFunction(() =>
      document.querySelector('.git-diff')?.innerText.includes('useCurrentSession'),
    );
    assert.equal(await page.$(writing), null);
    await click(filter);
    await page.waitForSelector('.git-diff-comment-button');
    await click('[data-draft-review]');
    await page.waitForSelector('dialog.draft-review[open] [data-draft-outcome]', { visible: true });
    await click('[data-draft-close]');
    await page.waitForSelector('dialog.draft-review[open]', { hidden: true });
    check(
      'Whitespace filtering survives history navigation and reload, and unfiltered review restores the original rows',
      true,
    );

    step = 'keep stale and incomplete comparison results separate from the live MR';
    const count = server.comparisons.length;
    await visit('?fromVersion=99&version=41');
    await page.waitForFunction(() => document.body.innerText.includes('Could not load changes'));
    await actions(false);
    assert.equal(server.comparisons.length, count);
    assert.equal(await page.$('.git-diff-file'), null);
    await visit('?fromVersion=41&version=40');
    await page.waitForFunction(() => document.body.innerText.includes('The GitLab comparison timed out'));
    assert.equal(await page.$('.git-diff-file'), null);
    await actions(false);
    await page.setViewport({ width: 320, height: 740, hasTouch: true });
    await click('[data-compare-pushes]');
    await page.waitForSelector(submit, { visible: true });
    assert.ok(
      await page.$eval(
        '[data-push-dialog]',
        (dialog) =>
          dialog.scrollWidth <= dialog.clientWidth && dialog.getBoundingClientRect().right <= innerWidth,
      ),
    );
    await screen('mr-compare-mobile');
    await page.keyboard.press('Escape');
    await page.waitForSelector(submit, { hidden: true });
    check(
      'Unavailable pushes and timeouts do not show the live patch, and the comparison dialog fits a narrow phone',
      true,
    );
    step = 'preserve drafts across panels, tabs and accounts';
    await page.setViewport({ width: 1280, height: 800, hasTouch: false });
    await visit();
    await checkDrafts({ page, server, check, click, screen });
    assert.deepEqual(errors, []);
  } catch (error) {
    await screen('mr-versions-failed').catch(() => {});
    const details = await page.evaluate(() => document.body.innerText.slice(-950)).catch(() => '');
    check('MR versions can ' + step, false, [page.url(), error.stack, details, ...errors].join('\n'));
  } finally {
    if (browser.connected) await context.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    await checkReviewVersions({
      browser,
      base: process.env.BASE ?? 'http://localhost:1420',
      check(label, passed, details) {
        if (passed) console.log('✓ ' + label);
        else {
          console.error('✗ ' + label + '\n' + details);
          process.exitCode = 1;
        }
      },
    });
  } finally {
    await browser.close();
  }
}
