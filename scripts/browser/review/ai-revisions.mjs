import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {
  createFixture,
  filePath,
  host,
  iid,
  mrApiPath,
  projectId,
} from '../discussion/fixture.mjs';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:1420';
const heads = ['a', 'b', 'c', 'd'].map((value) => value.repeat(40));
const target = 'const useCurrentSession = true;';
const firstQuestion = 'Why is the session selected here?';
const firstReply = `Mock answer for ${heads[0].slice(0, 7)}`;
const file = `[id="diff-file-${encodeURIComponent(`${filePath}\0${filePath}`)}"]`;
const lineAction = `${file} .git-diff-ai-button`;
const thread = '[data-ai-diff-thread]';
const question = `${thread} textarea`;
const threads = '[data-ai-review-threads]';
const fixture = createFixture();
const writes = [];
let revision = 0;

const changedFiles = () => revision >= 2 ? [] : [{
  old_path: filePath,
  new_path: filePath,
  a_mode: '100644',
  b_mode: '100644',
  new_file: false,
  renamed_file: false,
  deleted_file: false,
  diff: [
    revision === 0 ? '@@ -178,4 +198,6 @@' : '@@ -218,4 +238,6 @@',
    ' // earlier context',
    ' // setup',
    ' // current context',
    `+${target}`,
    '+clearSessionOnSignOut();',
    ' return currentSession;',
  ].join('\n'),
}];

const json = (request, value, status = 200) => request.respond({
  status,
  contentType: 'application/json',
  body: JSON.stringify(value),
});

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.setViewport({ width: 1366, height: 920 });

  await mockProxy(page, '*/git-proxy/*', async (request) => {
    const url = new URL(request.url());
    const prefix = `/git-proxy/${host}`;
    if (!url.pathname.startsWith(`${prefix}/`)) return json(request, {}, 403);
    const path = url.pathname.slice(prefix.length);
    const sha = heads[revision];
    const isReviewStatusNote = (path === `${mrApiPath}/notes` && request.method() === 'POST' ||
      path === `${mrApiPath}/notes/1000` && request.method() === 'PUT') &&
      JSON.parse(request.postData() || '{}').body?.startsWith('👀\n\n<!-- githome-reviewed-files:v1\n');
    if (!['GET', 'HEAD'].includes(request.method()) &&
        !['/api/graphql', '/api/v4/markdown'].includes(path) && !isReviewStatusNote) {
      writes.push([request.method(), path]);
      return json(request, {}, 403);
    }
    if (path === `${mrApiPath}/diffs`) return json(request, changedFiles());
    if (path.endsWith('/diffs_batch.json') && !url.searchParams.has('diff_id')) {
      return json(request, { diff_files: changedFiles() });
    }
    if (path === `/api/v4/projects/${projectId}/repository/files/${encodeURIComponent(filePath)}/raw`) {
      assert.equal(url.searchParams.get('ref'), sha);
      return revision === 3
        ? json(request, { message: '404 File Not Found' }, 404)
        : request.respond({ status: 200, contentType: 'text/plain', body: `// no longer changed\n${target}\n` });
    }
    if (path === `/api/v4/projects/${projectId}/repository/commits/${sha}`) {
      return json(request, { id: sha });
    }
    return fixture.handle({
      ...request,
      respond(response) {
        const body = response.body
          .replaceAll('current-head', sha)
          .replaceAll('current-base', 'e'.repeat(40))
          .replaceAll('current-start', 'f'.repeat(40));
        if (path !== mrApiPath) return request.respond({ ...response, body });
        const detail = JSON.parse(body);
        detail.changes_count = String(changedFiles().length);
        detail.updated_at = `2026-12-02T10:00:0${revision}Z`;
        return request.respond({ ...response, body: JSON.stringify(detail) });
      },
    });
  });
  await mockProxy(page, '*/forge-proxy/*', (request) => json(request, {}, 403));

  await page.evaluateOnNewDocument((mockHost) => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'review-revisions', provider: 'gitlab', gitToken: 'mock-token', gitlabUrl: `https://${mockHost}` }],
      activeId: 'review-revisions',
    }));
    window.aiRequests = [];
    const listeners = new Set();
    window.githomeAi = {
      status: async () => ({ installed: true, loggedIn: true, version: '0.170.0' }),
      models: async () => [],
      cancel: async () => {},
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      async run(request) {
        window.aiRequests.push(request);
        const revisionId = request.workspace.revision.slice(0, 7);
        const text = `Mock answer for ${revisionId}`;
        for (const listener of listeners) listener({ requestId: request.requestId, type: 'running' });
        return { status: 'ok', threadId: request.threadId ?? `session-${revisionId}`, text };
      },
    };
  }, host);

  const waitForText = (value) => page.waitForFunction(
    (selector, text) => document.querySelector(selector)?.textContent?.includes(text),
    {},
    thread,
    value,
  );
  const openLineThread = async () => {
    await page.waitForSelector(lineAction);
    const clicked = await page.$$eval(lineAction, (buttons, code) => {
      const button = buttons.find((item) => item.closest('[data-diff-row-id]')?.textContent.includes(code));
      button?.click();
      return Boolean(button);
    }, target);
    assert.ok(clicked, 'AI control for the selected diff line exists');
    await page.waitForSelector(question, { visible: true });
  };
  const openListedThread = async () => {
    await page.$eval(`${threads} details summary`, (summary) => summary.click());
    await page.$eval(`${threads} details li button`, (button) => button.click());
    await page.waitForSelector(`${threads} ${thread}`);
    await waitForText(firstReply);
  };
  const ask = async (value, sha) => {
    const offset = await page.evaluate(() => window.aiRequests.length);
    await page.waitForSelector(question, { visible: true });
    await page.$eval(question, (field) => field.select());
    await page.type(question, value);
    await page.$eval(`${thread} button[type="submit"]`, (button) => button.click());
    await page.waitForFunction((length) => window.aiRequests.length > length, {}, offset);
    await waitForText(`Mock answer for ${sha.slice(0, 7)}`);
    return page.evaluate((index) => window.aiRequests[index], offset);
  };

  await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
  await openLineThread();
  const initial = await ask(firstQuestion, heads[0]);
  assert.equal(initial.workspace.revision, heads[0]);
  assert.equal(initial.forge.mode, 'write');
  assert.deepEqual(JSON.parse(initial.context).selectedLines, ['+201', '+201']);

  // Simulate a push without touching the page or selecting a diff version.
  revision = 1;
  assert.equal(await page.evaluate(() => window.aiRequests.length), 1);
  const fresh = await ask('Is it still needed after the push?', heads[1]);
  assert.equal(fresh.workspace.revision, heads[1]);
  assert.equal(fresh.forge.mode, 'read', 'a stale review can still ask questions without permitting writes');
  assert.equal(fresh.threadId, undefined, 'Codex sessions cannot be resumed in another Git workspace');
  const updated = JSON.parse(fresh.context);
  assert.deepEqual(updated.selectedLines, ['+241', '+241']);
  assert.equal(updated.fragmentStatus, 'moved');
  assert.equal(updated.previousReviewContext.checkedOutCommit, heads[0]);
  assert.match(updated.previousReviewContext.diff, /useCurrentSession/);
  assert.deepEqual(updated.conversationHistory, [{ question: firstQuestion, answer: firstReply }]);
  await waitForText('The fragment moved in the latest version.');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openLineThread();
  await waitForText('Line +241');
  await waitForText(firstReply);
  assert.equal(await page.evaluate(() => window.aiRequests.length), 0, 'reattaching never calls Codex');

  // The selected line survives in the source file, but the current MR has no diff.
  revision = 2;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(threads);
  assert.equal(await page.$(lineAction), null);
  await openListedThread();
  const unchanged = await ask('Was the code removed?', heads[2]);
  assert.equal(unchanged.forge.mode, 'write', 'a detached thread still has the current repository API');
  const outside = JSON.parse(unchanged.context);
  assert.equal(outside.fragmentStatus, 'outsideDiff');
  assert.equal(outside.originalReviewContext.checkedOutCommit, heads[0]);
  await waitForText('The previous fragment is still in the file but was not found in the latest diff.');

  // Missing-file response is trustworthy only when the new commit also resolves.
  revision = 3;
  const removal = await ask('And after the latest force push?', heads[3]);
  assert.equal(removal.workspace.revision, heads[3]);
  assert.equal(JSON.parse(removal.context).fragmentStatus, 'removed');
  await waitForText('The file was deleted in the latest version.');

  assert.deepEqual(writes, []);
  console.log('✓ Local AI thread follows an MR push, preserves history, and distinguishes code outside the diff from a missing file');
} finally {
  await browser.close();
}
