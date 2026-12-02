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
const systemPrompt = 'Use one paragraph and mention the relevant path.';
const markdownAnswer = [
  '## Answer from mock Codex',
  '',
  'Try `clearSessionOnSignOut` or see the [docs](https://example.com/docs).',
  '',
  '- [x] Check the session',
  '',
  '| Function | Status |',
  '| --- | --- |',
  '| clearSessionOnSignOut | ~~pending~~ |',
  '',
  '```ts',
  'clearSessionOnSignOut();',
  '```',
].join('\n');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(60_000);
  await page.setViewport({ width: 1366, height: 920 });
  const reopenLineThread = async (code) => {
    await page.waitForFunction((selector, code) => {
      const button = [...document.querySelectorAll(selector)].find(item =>
        item.closest('.group')?.querySelector('code')?.textContent.includes(code),
      );
      return button?.getAttribute('aria-expanded') === 'false' &&
        button.getAttribute('aria-label') === 'Open AI thread' &&
        getComputedStyle(button).opacity === '1' &&
        !button.closest('.group').matches(':hover');
    }, {}, lineAction, code);
    await page.$$eval(lineAction, (buttons, code) => {
      buttons.find(item => item.closest('.group')?.querySelector('code')?.textContent.includes(code)).click();
    }, code);
  };
  const fixture = createFixture();
  await mockProxy(page, `*/git-proxy/${host}/*`, request => fixture.handle({
    ...request,
    respond: response => request.respond({
      ...response,
      body: response.body.replaceAll('current-head', head),
    }),
  }));
  await page.evaluateOnNewDocument((host, markdownAnswer) => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'review', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: `https://${host}` }],
      activeId: 'review',
    }));
    window.aiRequests = [];
    window.aiCancelled = [];
    const listeners = new Set();
    window.githomeAi = {
      status: async () => ({ installed: true, loggedIn: true, version: '0.170.0' }),
      models: async () => [
        { id: 'review-model', label: 'Review model', reasoningEfforts: ['high'] },
        { id: 'search-model', label: 'Search model', reasoningEfforts: ['low'] },
      ],
      cancel: async (requestId) => {
        window.aiCancelled.push(requestId);
        window.finishAiTurn('cancelled');
      },
      subscribe: listener => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      run: async request => {
        window.aiRequests.push(request);
        for (const notify of listeners) notify({ requestId: request.requestId, type: 'running' });
        for (const notify of listeners) notify({ requestId: request.requestId, type: 'delta', delta: 'Reading the `selected change`' });
        const status = await new Promise(resolve => { window.finishAiTurn = resolve; });
        if (status === 'cancelled') return { status };
        return { status: 'ok', threadId: request.threadId ?? 'test-thread', text: markdownAnswer };
      },
    };
  }, host, markdownAnswer);

  await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
  await page.click('button[aria-label="Settings"]');
  await page.locator('dialog button::-p-text(Integrations)').click();
  const systemPromptSelector = 'dialog textarea[aria-describedby="settings-codex-system-prompt-description"]';
  assert.equal(await page.$eval(systemPromptSelector, field => field.value), 'Answer more simply and concisely');
  await page.locator(systemPromptSelector).fill(systemPrompt);
  await page.waitForSelector('dialog fieldset select option[value="review-model"]');
  const [reviewModel, reviewEffort, searchModel, searchEffort] = await page.$$('dialog fieldset select');
  await reviewModel.select('review-model');
  await reviewEffort.select('high');
  await searchModel.select('search-model');
  await searchEffort.select('low');
  await page.$eval('dialog header button', button => button.click());

  await page.waitForSelector(fileAction);
  await page.$eval(fileAction, button => button.click());
  await page.waitForSelector(question);
  assert.equal(await page.$eval(question, field => field.value), 'Why was this change needed?');
  await page.$eval(send, button => button.click());
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent === 'selected change', {}, `${thread} p > code`);
  const request = await page.evaluate(() => window.aiRequests[0]);
  assert.deepEqual(
    [request.task, request.model, request.effort],
    ['discuss', 'review-model', 'high'],
  );
  assert.equal(request.workspace.revision, head);
  assert.equal(request.systemPrompt, systemPrompt);
  assert.equal(request.language, 'en');
  assert.equal(request.workspace.repositoryUrl, `https://${host}/team/session.git`);
  assert.match(JSON.parse(request.context).diff, /clearSessionOnSignOut/);
  await page.evaluate(() => window.finishAiTurn());
  await page.waitForSelector(`${thread} h2`);
  await page.waitForSelector(`${thread} pre[data-shiki-enhanced="true"]`);
  assert.equal(await page.$eval(`${thread} h2`, heading => heading.textContent), 'Answer from mock Codex');
  assert.equal(await page.$eval(`${thread} p > code`, code => code.textContent), 'clearSessionOnSignOut');
  assert.equal(await page.$eval(`${thread} a`, link => link.href), 'https://example.com/docs');
  assert.ok(await page.$(`${thread} input[type="checkbox"]:checked:disabled`));
  assert.equal(await page.$eval(`${thread} table del`, del => del.textContent), 'pending');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(fileAction);
  await page.$eval(fileAction, button => button.click());
  await page.waitForSelector(`${thread} table`);
  assert.equal(await page.$(`${thread} select`), null);
  await page.type(question, 'Where is `clearSessionOnSignOut` called?');
  await page.$eval(send, button => button.click());
  await page.waitForFunction(() => window.aiRequests.length === 1);
  assert.equal(await page.evaluate(() => window.aiRequests[0].systemPrompt), systemPrompt);
  await page.waitForFunction(selector => {
    return [...document.querySelectorAll(selector)].some(
      paragraph => paragraph.textContent === 'Where is clearSessionOnSignOut called?',
    );
  }, {}, `${thread} p:has(> code)`);
  assert.deepEqual(
    await page.evaluate(() => {
      const { threadId, task, model, effort } = window.aiRequests[0];
      return [threadId, task, model, effort];
    }),
    ['test-thread', 'search', 'search-model', 'low'],
  );
  await page.evaluate(() => window.finishAiTurn());
  await page.waitForSelector(question);
  await page.$eval(fileAction, button => button.click());

  await page.waitForSelector(lineAction);
  await page.$$eval(lineAction, buttons => {
    const button = buttons.find(item => item.closest('.group')?.querySelector('code')?.textContent.includes('useCurrentSession'));
    if (!button) throw new Error('Mock diff line for useCurrentSession is not rendered');
    button.click();
  });
  await page.waitForSelector(question);
  assert.match(await page.$eval(thread, panel => panel.textContent), /Line \+201/);
  await page.$eval(send, button => button.click());
  await page.waitForFunction(() => window.aiRequests.length === 2);
  const inline = await page.evaluate(() => JSON.parse(window.aiRequests[1].context));
  assert.deepEqual(inline.selectedLines, ['+201', '+201']);
  assert.match(inline.diff, /useCurrentSession/);
  assert.doesNotMatch(inline.diff, /clearSessionOnSignOut/);
  await page.$eval(`${thread} header button`, button => button.click());
  await page.waitForSelector(thread, { hidden: true });
  await reopenLineThread('useCurrentSession');
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent === 'selected change', {}, `${thread} p > code`);
  assert.equal(await page.evaluate(() => window.aiRequests.length), 2);
  assert.deepEqual(await page.evaluate(() => window.aiCancelled), []);
  await page.$eval(`${thread} button:not([aria-label])`, button => button.click());
  await page.waitForSelector(question);
  assert.equal(await page.evaluate(() => window.aiCancelled[0]), await page.evaluate(() => window.aiRequests[1].requestId));
  assert.equal(await page.$eval(question, field => field.value), 'Why was this change needed?');
  await page.$eval(`${thread} header button`, button => button.click());

  await page.$$eval(`${file} .git-diff-comment-button:not(.git-diff-ai-button)`, buttons => {
    const forCode = text => buttons.find(item => item.closest('.group')?.querySelector('code')?.textContent.includes(text));
    const first = forCode('useCurrentSession');
    const last = forCode('clearSessionOnSignOut');
    if (!first || !last) throw new Error('Mock diff range is not rendered');
    first.click();
    last.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
  });
  await page.$$eval(lineAction, buttons => {
    const button = buttons.find(item => item.closest('.group')?.querySelector('code')?.textContent.includes('clearSessionOnSignOut'));
    if (!button) throw new Error('Mock diff line for clearSessionOnSignOut is not rendered');
    button.click();
  });
  await page.waitForSelector(question);
  await page.$eval(send, button => button.click());
  await page.waitForFunction(() => window.aiRequests.length === 3);
  const range = await page.evaluate(() => JSON.parse(window.aiRequests[2].context));
  assert.deepEqual(range.selectedLines, ['+201', '+202']);
  assert.match(range.diff, /useCurrentSession[\s\S]*clearSessionOnSignOut/);
  await page.evaluate(() => window.finishAiTurn());
  await page.waitForSelector(`${thread} table`);
  await page.$eval(`${thread} header button`, button => button.click());
  await page.waitForSelector(thread, { hidden: true });

  // Reload drops the selection. The marker must reopen the saved range, not a new single-line thread.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await reopenLineThread('clearSessionOnSignOut');
  await page.waitForSelector(`${thread} table`);
  assert.match(await page.$eval(`${thread} header`, header => header.textContent), /\+201.*\+202/);
  assert.equal(await page.evaluate(() => window.aiRequests.length), 0);
  assert.deepEqual(fixture.writes, []);
  console.log('✓ AI threads render Markdown, stream, reopen, cancel, and choose the task profile from the question');
} finally {
  await browser.close();
}
