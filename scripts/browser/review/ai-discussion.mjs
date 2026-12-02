import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createFixture, filePath, host, iid, projectId } from '../discussion/fixture.mjs';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const head = 'a'.repeat(40);
const file = `[id="diff-file-${encodeURIComponent(`${filePath}\0${filePath}`)}"]`;
const fileAction = `${file} header button[title="Discuss with AI"]`;
const lineAction = `${file} .git-diff-ai-button`;
const thread = '[data-ai-diff-thread]';
const question = `${thread} textarea`;
const send = `${thread} button[type="submit"]`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.setViewport({ width: 1366, height: 920 });
  const fixture = createFixture();
  await mockProxy(page, `*/git-proxy/${host}/*`, request => fixture.handle({
    ...request,
    respond: response => request.respond({
      ...response,
      body: response.body.replaceAll('current-head', head),
    }),
  }));
  await page.evaluateOnNewDocument(host => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'review', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: `https://${host}` }],
      activeId: 'review',
    }));
    window.aiRequests = [];
    const listeners = new Set();
    window.githomeAi = {
      status: async () => ({ installed: true, loggedIn: true, version: '0.170.0' }),
      cancel: async () => {},
      subscribe: listener => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      run: async request => {
        window.aiRequests.push(request);
        for (const notify of listeners) notify({ requestId: request.requestId, type: 'running' });
        for (const notify of listeners) notify({ requestId: request.requestId, type: 'delta', delta: 'Reading the selected change' });
        await new Promise(resolve => { window.finishAiTurn = resolve; });
        return { status: 'ok', threadId: request.threadId ?? 'test-thread', text: 'Answer from mock Codex' };
      },
    };
  }, host);

  await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(fileAction);
  await page.$eval(fileAction, button => button.click());
  await page.waitForSelector(question);
  assert.equal(await page.$eval(question, field => field.value), 'Why was this change needed?');
  await page.$eval(send, button => button.click());
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Reading the selected change'), {}, thread);
  const request = await page.evaluate(() => window.aiRequests[0]);
  assert.equal(request.workspace.revision, head);
  assert.equal(request.workspace.repositoryUrl, `https://${host}/team/session.git`);
  assert.match(JSON.parse(request.context).diff, /clearSessionOnSignOut/);
  await page.evaluate(() => window.finishAiTurn());
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Answer from mock Codex'), {}, thread);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(fileAction);
  await page.$eval(fileAction, button => button.click());
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Answer from mock Codex'), {}, thread);
  await page.type(question, 'Where is this used?');
  await page.$eval(send, button => button.click());
  await page.waitForFunction(() => window.aiRequests.length === 1);
  assert.equal(await page.evaluate(() => window.aiRequests[0].threadId), 'test-thread');
  await page.evaluate(() => window.finishAiTurn());
  await page.waitForSelector(question);
  await page.$eval(fileAction, button => button.click());

  await page.waitForSelector(lineAction);
  await page.$$eval(lineAction, buttons => buttons[1].click());
  await page.waitForSelector(question);
  assert.match(await page.$eval(thread, panel => panel.textContent), /Line \+201/);
  await page.$eval(send, button => button.click());
  await page.waitForFunction(() => window.aiRequests.length === 2);
  const inline = await page.evaluate(() => JSON.parse(window.aiRequests[1].context));
  assert.deepEqual(inline.selectedLines, ['+201', '+201']);
  assert.match(inline.diff, /useCurrentSession/);
  assert.doesNotMatch(inline.diff, /clearSessionOnSignOut/);
  assert.deepEqual(fixture.writes, []);
  console.log('✓ AI file and line threads stream, reopen, and never post to GitLab');
} finally {
  await browser.close();
}
