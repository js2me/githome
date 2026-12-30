import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { host, iid, projectId } from '../../discussion/fixture.mjs';
import { mockProxy } from '../../mock-proxy.mjs';
import { body, createIssueFixture, href, projectPath, threadId, title } from './fixture.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const lang = process.env.TEST_LANGUAGE || 'en';
const words = JSON.parse(
  readFileSync(new URL('../../../../src/shared/lib/i18n/locales/' + lang + '.json', import.meta.url)),
);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const fixture = createIssueFixture();
const errors = [];
const account = 'discussion-issues';
const actions = (id) => '[data-discussion-actions="' + id + '"]';
const feed = '.mr-overview-content ';
const inline = '.git-diff-discussion ';
const command = '[data-create-thread-issue]';
const active = 'dialog[open][data-thread-issue-dialog]';
const field = (name) => active + ' [name=' + name + ']';
const submit = '[data-thread-issue-submit]';
const cancel = '[data-thread-issue-cancel]';
const discard = 'dialog[open]:not([data-thread-issue-dialog]) .gh-btn-danger';
const result = (key) => '[data-thread-issue-result=' + key + ']';
const click = (selector) => page.locator(selector).click();
const visible = (selector) => page.waitForSelector(selector, { visible: true });
const hidden = (selector) => page.waitForSelector(selector, { hidden: true });
const read = (selector) => page.$eval(selector, (el) => el.innerText);
const value = (selector) => page.$eval(selector, (el) => el.value);
const key = (name) => page.keyboard.press(name);
const center = async (selector) => {
  await visible(selector);
  await page.$eval(selector, (el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
};
const menu = async (place = feed, id = threadId) => {
  const selector = place + actions(id);
  await center(selector);
  await click(selector);
  await visible(selector + '[aria-expanded=true]');
};
const open = async (place = feed) => {
  await menu(place);
  await click(command);
  await visible(active);
};
const ready = () => visible(submit + ':enabled');
const problem = async (name) => {
  await visible(active + ' [role=alert]');
  assert.equal(await read(active + ' [role=alert]'), words['mrFollow.' + name]);
};
const shot = async (name) => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({
      path: process.env.GITHOME_SCREENSHOTS + '/mr-discussion-issues-' + name + '.webp',
    });
};
const screen = async (name) => {
  await shot(name);
  assert.deepEqual(
    await page.$$eval(active + ',' + active + ' :is(header,footer,.gh-dialog-body,button)', (elements) =>
      elements
        .filter(
          (el) =>
            el.scrollWidth > el.clientWidth + 1 ||
            el.getBoundingClientRect().right > innerWidth + 1 ||
            el.getBoundingClientRect().left < 0,
        )
        .map((el) => el.innerText),
    ),
    [],
  );
};
const desktop = { width: 1360, height: 900 };
const mobile = { width: 320, height: 610 };
const reload = async () => {
  await page.goto(base + '/repository/' + projectId + '/merge-requests/' + iid + '?account=' + account, {
    waitUntil: 'domcontentloaded',
  });
  await visible(inline + actions(threadId));
};
let step = 'read-only menu in file diff';
try {
  page.setDefaultTimeout(11000);
  page.on('pageerror', (err) => errors.push(err.stack));
  await page.setViewport(desktop);
  await page.evaluateOnNewDocument(
    (host, lang, id) => {
      const account = { id, provider: 'gitlab', gitlabUrl: 'https://' + host, gitToken: 'fake' };
      localStorage.setItem('githome.language', lang);
      localStorage.setItem('githome:connections', JSON.stringify({ activeId: id, items: [account] }));
    },
    host,
    lang,
    account,
  );
  await mockProxy(page, '*/git-proxy/*', fixture.handle);
  await reload();
  await menu(inline);
  await visible(command);
  assert.equal(fixture.reads, 0);
  await key('Tab');
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
    words['mrFollow.copy'],
  );
  await key('Tab');
  assert.ok(await page.$(command + ':focus'));
  await key('Escape');
  await hidden(command);
  assert.ok(await page.$(inline + actions(threadId) + ':focus'));
  await open(inline);
  await ready();
  assert.ok((await read(active)).includes(projectPath + '!' + iid));
  assert.ok((await read(active)).includes('#91'));
  assert.equal(await read(active + ' blockquote'), body);
  assert.equal(fixture.reads, 1);
  assert.deepEqual(fixture.access, [{ path: projectPath, note: 'gid://gitlab/Note/91' }]);
  await key('Escape');
  await hidden(active);
  await visible(inline + actions(threadId) + ':focus');
  step = 'private or resolved discussion';
  await click('.mr-overview-segments button:nth-of-type(2)');
  await visible(feed + actions(threadId));
  for (const id of ['92', '93']) {
    await menu(feed, id);
    assert.equal(await page.$(command), null);
    await key('Escape');
    await hidden(feed + actions(id) + '[aria-expanded=true]');
  }
  assert.equal(await page.$(feed + actions('95')), null);
  step = 'permissions and private response';
  fixture.allowed = false;
  await open();
  await problem('denied');
  await hidden(active + ' blockquote');
  await visible(submit + ':disabled');
  await click(cancel);
  fixture.allowed = true;
  fixture.private = true;
  await open();
  await problem('private');
  await hidden(active + ' blockquote');
  await click(cancel);
  fixture.private = false;
  step = 'stale id and dirty form';
  await menu();
  await visible(command);
  await shot('menu');
  await click(command);
  await ready();
  await page.locator(field('title')).fill(title);
  fixture.stale = true;
  await click(submit);
  await problem('changed');
  await hidden(active + ' blockquote');
  assert.equal(await value(field('title')), title);
  await click(cancel);
  await visible(discard);
  await key('Escape');
  await hidden(discard);
  assert.equal(await value(field('title')), title);
  await click(cancel);
  await click(discard);
  await hidden(active);
  fixture.stale = false;
  assert.deepEqual(fixture.requests, []);
  step = 'mobile uncertainty and replay protection';
  await page.setViewport(mobile);
  await open();
  await ready();
  await screen('mobile');
  fixture.result = 'uncertain';
  await click(submit);
  await problem('uncertain');
  await hidden(submit);
  await screen('mobile-uncertain');
  await click(cancel);
  await open();
  await problem('uncertain');
  await hidden(submit);
  assert.equal(fixture.requests.length, 1);
  await click('[data-thread-issue-list]');
  await page.waitForFunction(
    (account) =>
      location.pathname === '/repository/77/issues' &&
      new URL(location.href).searchParams.get('account') === account,
    {},
    account,
  );
  step = 'issue created but thread still open';
  await page.setViewport(desktop);
  await reload();
  fixture.result = 'open';
  await open(inline);
  await ready();
  await click(submit);
  await visible(result('open'));
  await click(cancel);
  await open(inline);
  await visible(result('open'));
  await hidden(submit);
  await click(cancel);
  assert.equal(fixture.requests.length, 2);
  step = 'exact mutation and refreshed MR';
  await reload();
  fixture.result = 'resolved';
  fixture.pending = Promise.withResolvers();
  await click('.mr-overview-segments button:nth-of-type(2)');
  await open();
  await ready();
  await page.locator(field('title')).fill('  ');
  await visible(submit + ':disabled');
  await page.locator(field('title')).fill(title);
  await page.locator(field('description')).fill('Add regression tests');
  await click(field('confidential'));
  await screen('dialog');
  const { reads, lists } = fixture;
  await click(submit);
  await visible(submit + ':disabled');
  await key('Escape');
  await visible(cancel + ':disabled');
  fixture.pending.resolve();
  await visible(result('resolved'));
  await screen('resolved');
  assert.equal(fixture.reads, reads + 2);
  assert.ok(fixture.lists > lists);
  assert.equal(fixture.requests.length, 3);
  assert.deepEqual(fixture.requests[2], {
    title,
    description: 'Add regression tests\n\n[!7 · #91](' + href + ')',
    confidential: true,
    merge_request_to_resolve_discussions_of: iid,
    discussion_to_resolve: threadId,
  });
  assert.ok(fixture.requests.every((payload) => !payload.description.includes(body)));
  assert.deepEqual(fixture.writes, []);
  step = 'direct navigation to issue';
  await click('[data-thread-issue-open]');
  await page.waitForFunction(
    (title, account) =>
      location.pathname === '/repository/77/issues/34' &&
      new URL(location.href).searchParams.get('account') === account &&
      document.querySelector('header.issue-card h1')?.innerText.includes(title),
    {},
    title,
    account,
  );
  assert.deepEqual(errors, []);
  console.log('MR discussion issue passed', lang);
} catch (error) {
  console.error(
    step,
    await page.evaluate(() => document.body.innerText.slice(0, 1450)),
    fixture.requests,
    fixture.access,
    errors,
  );
  await shot('failure');
  throw error;
} finally {
  fixture.pending?.resolve();
  await browser.close();
}
