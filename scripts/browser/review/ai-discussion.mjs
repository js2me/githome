import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createFixture, discussionPath, filePath, host, iid, projectId } from '../discussion/fixture.mjs';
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
  const published = [];
  let fixtureHead = head;
  await mockProxy(page, `*/git-proxy/${host}/*`, request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === `/git-proxy/${host}${discussionPath}`) {
      const payload = JSON.parse(request.postData());
      published.push(payload);
      return request.respond({ status: 201, contentType: 'application/json', body: JSON.stringify({
        id: 'codex-discussion', individual_note: false, notes: [{
          id: 411, body: payload.body, position: payload.position, type: 'DiffNote',
          author: { id: 21, name: 'Example Reviewer', username: 'reviewer' },
          created_at: '2026-11-30T10:00:00Z', updated_at: '2026-11-30T10:00:00Z',
        }],
      }) });
    }
    return fixture.handle({
      ...request,
      respond: response => request.respond({
        ...response,
        body: response.body.replaceAll('current-head', fixtureHead),
      }),
    });
  });
  await page.evaluateOnNewDocument((host, markdownAnswer) => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'review', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: `https://${host}` }],
      activeId: 'review',
    }));
    window.aiRequests = [];
    window.aiCancelled = [];
    window.aiCommentResults = [];
    const listeners = new Set();
    window.callAiCommentTool = (index, callId, body) => {
      const { requestId } = window.aiRequests[index];
      for (const notify of listeners) notify({ requestId, type: 'publish-review-comment', callId, body });
    };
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
      finishReviewComment: async (requestId, callId, result) => {
        window.aiCommentResults.push({ requestId, callId, result });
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
  assert.equal((await page.$$(`${thread} form button[type="submit"]`)).length, 1, 'the composer has one send action');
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
  assert.deepEqual([request.forge.mode, request.forge.projectId, request.forge.reviewNumber], ['write', projectId, iid]);
  assert.equal(request.forge.repository, 'team/session');
  assert.equal(request.canPublishComment, undefined, 'file-level prompts have no exact line anchor');
  await page.evaluate(() => window.callAiCommentTool(0, 'not-authorized', 'This must not be posted.'));
  assert.doesNotMatch(request.context, /"gitToken"|"credentials"/);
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
      const { threadId, task, model, effort, forge } = window.aiRequests[0];
      return [threadId, task, model, effort, forge.mode];
    }),
    [null, 'search', 'search-model', 'low', 'write'],
  );
  assert.equal(await page.evaluate(() => JSON.parse(window.aiRequests[0].context).conversationHistory.length), 1);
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
  assert.equal(await page.evaluate(() => Boolean(window.aiRequests[1].canPublishComment)), true);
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
  assert.equal((await page.$$(`${thread} form button[type="submit"]`)).length, 1, 'inline prompts also use one send action');
  assert.equal(await page.evaluate(() => window.aiRequests.length), 0);
  assert.deepEqual(fixture.writes, []);
  assert.deepEqual(published, []);

  const comment = 'Why are both changes needed?';
  await page.locator(question).fill('Post a comment asking why both changes are needed.');
  await page.locator(send).click();
  await page.waitForFunction(() => window.aiRequests.length === 1);
  const publication = await page.evaluate(() => window.aiRequests[0]);
  assert.equal(publication.canPublishComment, true);
  assert.equal(publication.forge.mode, 'write');
  assert.equal(publication.threadId, undefined, 'publishing uses an isolated native turn');
  await page.evaluate((body) => {
    window.callAiCommentTool(0, 'publish', body);
    window.callAiCommentTool(0, 'duplicate', 'This must not be posted twice.');
  }, comment);
  await page.waitForFunction(() => window.aiCommentResults.some(({ callId, result }) => callId === 'publish' && result === 'published'));
  await page.waitForSelector(`${thread} [data-ai-publication-result="published"]`);
  assert.equal(published.length, 1);
  assert.equal(published[0].body, comment);
  assert.deepEqual({ ...published[0].position, line_range: undefined }, {
    position_type: 'text', base_sha: 'current-base', start_sha: 'current-start',
    head_sha: head, old_path: filePath, new_path: filePath, new_line: 202, line_range: undefined,
  });
  assert.equal(published[0].position.line_range.start.new_line, 201);
  assert.equal(published[0].position.line_range.end.new_line, 202);
  await page.evaluate(() => window.finishAiTurn());
  await page.waitForSelector(question);

  await page.locator(question).fill('Start a pipeline for the current repository.');
  await page.locator(send).click();
  await page.waitForFunction(() => window.aiRequests.length === 2);
  const write = await page.evaluate(() => window.aiRequests[1]);
  assert.equal(write.forge.mode, 'write');
  assert.equal(write.forge.projectId, projectId);
  assert.equal(write.canPublishComment, true, 'Codex can choose either API tool from the same composer');
  assert.equal(write.threadId, undefined);
  await page.evaluate(() => window.finishAiTurn());
  await page.waitForSelector(question);

  await page.locator(question).fill('Post a comment on this range after examining the code.');
  await page.locator(send).click();
  await page.waitForFunction(() => window.aiRequests.length === 3);
  fixtureHead = 'b'.repeat(40);
  await page.evaluate(() => window.callAiCommentTool(2, 'stale-head', 'This range has changed.'));
  await page.waitForFunction(() => window.aiCommentResults.some(({ callId, result }) => callId === 'stale-head' && result === 'unavailable'));
  await page.waitForSelector(`${thread} [data-ai-publication-result="unavailable"]`);
  assert.equal(published.length, 1, 'a changed MR head cannot receive a comment from the previous diff');
  await page.evaluate(() => window.finishAiTurn());
  console.log('✓ One send action lets Codex choose the repository API or an exact GitLab comment');
} finally {
  await browser.close();
}
