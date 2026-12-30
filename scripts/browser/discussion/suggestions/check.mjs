import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../../mock-proxy.mjs';
import { host, iid, projectId } from '../fixture.mjs';
import { createSuggestionsFixture } from './fixture.mjs';
import { checkApplication } from './apply.mjs';
import { checkInsertion } from './insert.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const server = createSuggestionsFixture();
const screen = async name => {
  if (process.env.GITHOME_SCREENSHOTS)
    await page.screenshot({ path: process.env.GITHOME_SCREENSHOTS + '/' + name + '.webp' });
};
try {
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => server.errors.push(error.stack));
  await page.setViewport({ width: 1340, height: 840 });
  await page.evaluateOnNewDocument(host => {
    const account = {
      id: 'suggestions', provider: 'gitlab', gitlabUrl: 'https://' + host, gitToken: 'fixture',
    };
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:connections', JSON.stringify({ activeId: account.id, items: [account] }));
  }, host);
  await mockProxy(page, '*/git-proxy/' + host + '/*', server.handle);
  const url = base + '/repository/' + projectId + '/merge-requests/' + iid;
  await page.goto(url);
  await checkInsertion({ page, server, screen });
  await checkApplication({ page, server, screen, url });
  assert.deepEqual(server.errors, []);
  console.log('GitLab suggestions, drafts, range comments, keyboard navigation, conflicts, stale reviews, permissions, single and batch commits, recovery and mobile checks passed');
} catch (error) {
  console.error(page.url(), server.errors, server.puts, await page.evaluate(() =>
    [...document.querySelectorAll('dialog[open], [data-review-draft], [role=alert]')].map(
      el => el.innerText.slice(-280),
    ),
  ));
  await screen('mr-suggestions-failed');
  throw error;
} finally {
  server.delay?.resolve();
  await browser.close();
}
