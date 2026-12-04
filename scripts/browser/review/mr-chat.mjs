import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createFixture, filePath, host, iid, projectId } from '../discussion/fixture.mjs';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const url = `${base}/repository/${projectId}/merge-requests/${iid}?version=40`;
const chat = '[data-ai-mr-chat]';
const question = `${chat} textarea`;
const toolbar = `${chat} [data-comment-editor-toolbar]`;
const threadIcon = `${chat} header [data-ai-agent-icon]`;
const tabIcon = '.mr-overview-segments button:last-child [data-ai-agent-icon]';
const workspaceIcon = '.workbench-tab-target [data-ai-agent-icon]';
const starAnimation = (icon) => getComputedStyle(icon.querySelector('.ai-agent-icon-star')).animationName;
const fixture = createFixture();
let head = 'a'.repeat(40);
let state = 'opened';
let traceReads = 0;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
  await mockProxy(page, `*/git-proxy/${host}/*`, (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith(`/projects/${projectId}/pipelines/1234/jobs`)) {
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify([
        { id: 5678, name: 'tests', stage: 'test', status: 'failed', failure_reason: 'script_failure' },
      ]) });
    }
    if (pathname.endsWith(`/projects/${projectId}/jobs/5678/trace`)) {
      traceReads++;
      return request.respond({ status: 200, contentType: 'text/plain', body: 'x'.repeat(9_000) + '\nError: lockfile is out of date' });
    }
    return fixture.handle({
      ...request,
      respond: (response) => {
        let body = response.body.replaceAll('current-head', head).replaceAll('older-head', 'c'.repeat(40));
        if (response.status === 200 && pathname.endsWith(`/merge_requests/${iid}`)) {
          body = JSON.stringify({
            ...JSON.parse(body), state, source_project_id: projectId,
            head_pipeline: { id: 1234, project_id: projectId, status: 'failed', sha: head },
          });
        }
        return request.respond({ ...response, body });
      },
    });
  });
  await page.evaluateOnNewDocument((host) => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'review', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: `https://${host}` }],
      activeId: 'review',
    }));
  }, host);

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.mr-overview-segments button');
  assert.deepEqual(
    await page.$$eval('.mr-overview-segments button', (buttons) =>
      buttons.map((button) => button.firstChild?.textContent),
    ),
    ['Description', 'Discussion', 'Commits'],
    'the web version does not show the desktop-only Chat tab',
  );
  assert.equal(await page.$eval('.mr-overview-segments button[aria-pressed="true"]', (button) => button.textContent), 'Description');

  await page.setViewport({ width: 1366, height: 920 });
  await page.evaluateOnNewDocument(() => {
    window.aiRequests = [];
    window.aiCancellations = [];
    window.pipelineReports = [];
    const listeners = new Set();
    window.githomeAi = {
      status: async () => ({ installed: true, loggedIn: true }),
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      cancel: async (requestId) => {
        window.aiCancellations.push(requestId);
        window.finishChat({ status: 'cancelled' });
      },
      finishPipelineRead: async (...args) => window.pipelineReports.push(args),
      run: async (request) => {
        window.aiRequests.push(request);
        for (const listener of listeners) {
          listener({ requestId: request.requestId, type: 'running' });
          listener({ requestId: request.requestId, type: 'delta', delta: 'Reading the review' });
        }
        return new Promise((resolve) => { window.finishChat = resolve; });
      },
    };
    window.readPipeline = () => listeners.forEach((listener) => listener({
      requestId: window.aiRequests.at(-1).requestId, type: 'read-pipeline', callId: 'read-ci',
    }));
  });

  const select = (tab) => page.locator(`.mr-overview-segments button::-p-text(${tab})`).click();
  const send = async (text) => {
    await page.locator(question).fill(text);
    await page.locator(`${chat} button[type=submit]`).click();
    await page.waitForFunction((text) => window.aiRequests.at(-1)?.question === text, {}, text);
    return page.evaluate(() => {
      const { attachments, ...request } = window.aiRequests.at(-1);
      return {
        ...request,
        attachments: attachments?.map(({ name, type, bytes, frames }) => ({
          name, type, size: bytes.byteLength, frames: frames?.map(({ seconds, bytes }) => ({ seconds, size: bytes.byteLength })),
        })),
      };
    });
  };
  const answer = (text) => page.evaluate((text) => {
    window.finishChat({ status: 'ok', threadId: 'mr-chat-thread', text });
  }, text);

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.mr-overview-segments button');
  const tabs = await page.$$eval('.mr-overview-segments button', (buttons) =>
    buttons.map((button) => button.textContent),
  );
  assert.match(tabs.at(-2), /^Commits/);
  assert.equal(tabs.at(-1), 'Chat');
  await select('Chat');
  await page.waitForSelector(question, { visible: true });
  assert.equal(await page.$eval(question, (field) => field.value), '');
  assert.deepEqual(await page.$$eval(`${toolbar} button`, (buttons) =>
    buttons.map((button) => [button.getAttribute('aria-label'), button.textContent]),
  ), [['Attach image or video', '']]);

  await page.waitForFunction((selector) => document.activeElement === document.querySelector(selector), {}, question);
  await select('Commits');
  await select('Chat');
  await page.waitForFunction((selector) => document.activeElement === document.querySelector(selector), {}, question);

  await page.$eval(question, async (field) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const png = await new Promise((resolve) => canvas.toBlob(resolve));
    const transfer = new DataTransfer();
    transfer.items.add(new File([png], 'screenshot.png', { type: 'image/png' }));
    field.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }));
  });
  await page.waitForFunction((chat) => {
    const preview = document.querySelector(`${chat} form img[src^="blob:"]`);
    return preview?.complete && preview.naturalWidth === 16;
  }, {}, chat);
  const chooserPromise = page.waitForFileChooser();
  await page.locator(`${toolbar} button`).click();
  const chooser = await chooserPromise;
  assert.equal(chooser.isMultiple(), true);
  await chooser.accept([fileURLToPath(new URL('../fixtures/comment-video.webm', import.meta.url))]);
  await page.waitForFunction((chat) => document.querySelector(chat)?.textContent.includes('comment-video.webm'), {}, chat);

  assert.equal(await page.$eval(threadIcon, starAnimation), 'none');
  assert.equal(await page.$(workspaceIcon), null);
  const first = await send('Summarize the merge request.');
  await page.waitForSelector(`${threadIcon}[data-active="true"]`);
  await page.waitForSelector(`${workspaceIcon}[data-active="true"]`);
  assert.equal(await page.$eval(threadIcon, starAnimation), 'ai-agent-shimmer');
  assert.equal(await page.$eval(tabIcon, starAnimation), 'ai-agent-shimmer');
  assert.equal(await page.$eval(workspaceIcon, starAnimation), 'ai-agent-shimmer');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  assert.equal(await page.$eval(threadIcon, starAnimation), 'none');
  assert.equal(await page.$eval(workspaceIcon, starAnimation), 'none');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  const context = JSON.parse(first.context);
  assert.equal(first.workspace.revision, head, 'chat ignores the selected historical diff');
  assert.equal(context.scope, 'mergeRequest');
  assert.equal(context.title, 'Make sessions independent');
  assert.equal(context.description, 'Review session changes');
  assert.equal(context.oldPath, undefined);
  assert.match(context.diff, /clearSessionOnSignOut/);
  assert.ok(context.diff.includes(filePath));
  assert.deepEqual(first.attachments.map(({ name, type }) => ({ name, type })), [
    { name: 'screenshot.png', type: 'image/png' },
    { name: 'comment-video.webm', type: 'video/webm' },
  ]);
  assert.ok(first.attachments.every(({ size }) => size > 0));
  assert.ok(first.attachments[1].frames?.every(({ size }) => size > 0) && first.attachments[1].frames.length > 0);
  assert.equal(first.canEdit, true);
  assert.equal(first.fullAccess, true);
  assert.equal(first.canReadPipeline, true);
  assert.equal(traceReads, 0, 'ordinary replies do not automatically load logs');
  assert.equal(first.canPublishComment, undefined);

  await select('Discussion');
  await page.waitForSelector(chat, { hidden: true });
  assert.equal(await page.$eval(tabIcon, starAnimation), 'ai-agent-shimmer');
  await page.$eval('.mr-overview-segments button:last-child', (button) => button.click());
  await page.waitForSelector(chat, { visible: true });
  const leaveReview = async () => {
    await page.locator('.workbench-tab-home').click();
    await page.waitForFunction((chat) => !document.querySelector(chat), {}, chat);
  };
  const returnToReview = () =>
    page.locator('.workbench-tab-target::-p-text(Make sessions independent)').click();
  await leaveReview();
  assert.equal(await page.$eval(workspaceIcon, starAnimation), 'ai-agent-shimmer');
  await returnToReview();
  assert.deepEqual(await page.evaluate(() => window.aiCancellations), []);
  await page.waitForSelector(chat, { visible: true });
  await page.waitForSelector(`${threadIcon}[data-active="true"]`);
  assert.match(await page.$eval(chat, (panel) => panel.textContent), /Reading the review/);
  await leaveReview();
  await answer('Review-wide summary');
  await page.waitForFunction((icon) => !document.querySelector(icon), {}, workspaceIcon);
  await returnToReview();
  await page.waitForSelector(chat, { visible: true });
  await page.waitForFunction((chat) => document.querySelector(chat)?.textContent.includes('Review-wide summary'), {}, chat);

  assert.equal(await page.$eval(threadIcon, starAnimation), 'none');
  assert.equal(await page.$eval(tabIcon, starAnimation), 'none');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await select('Chat');
  await page.waitForFunction((chat) => document.querySelector(chat)?.textContent.includes('Review-wide summary'), {}, chat);
  assert.match(await page.$eval(chat, (panel) => panel.textContent), /screenshot.png.*comment-video.webm/);
  head = 'b'.repeat(40);
  const followup = await send('Find the failed job and fix it.');
  assert.equal(followup.workspace.revision, head);
  assert.deepEqual(followup.workspace.push, {
    repositoryUrl: `https://${host}/team/session.git`,
    branch: 'feature',
  });
  assert.equal(followup.canEdit, true);
  assert.equal(followup.canReadPipeline, true);
  assert.equal(followup.threadId, undefined);
  assert.deepEqual(JSON.parse(followup.context).conversationHistory, [
    { question: 'Summarize the merge request.', answer: 'Review-wide summary' },
  ]);
  await page.evaluate(() => {
    window.readPipeline();
    window.readPipeline();
  });
  await page.waitForFunction(() => window.pipelineReports.length === 1);
  const [requestId, callId, report] = await page.evaluate(() => window.pipelineReports[0]);
  assert.equal(requestId, followup.requestId);
  assert.equal(callId, 'read-ci');
  assert.match(report, /\[Earlier output omitted\]/);
  assert.match(report, /Error: lockfile is out of date/);
  assert.ok(report.length < 9_000);
  assert.equal(traceReads, 1);
  await answer('Updated review summary');
  await page.waitForFunction((chat) => document.querySelector(chat)?.textContent.includes('Updated review summary'), {}, chat);
  state = 'closed';
  const closed = await send('Fix it in this closed merge request');
  assert.equal(closed.canEdit, undefined);
  assert.equal(closed.fullAccess, true);
  assert.equal(closed.workspace.push, undefined);
  assert.equal(closed.canReadPipeline, true);
  await answer('Closed review summary');
  await page.waitForSelector(question);
  const cancelled = await send('One more question');
  await page.locator('.workbench-item-tab button[aria-label^="Close"]').click();
  await page.waitForFunction(() => window.aiCancellations.length > 0);
  assert.deepEqual(await page.evaluate(() => window.aiCancellations), [cancelled.requestId]);
  assert.deepEqual(fixture.writes, []);
  console.log('✓ MR chat animates its workspace tab, survives tab switches, cancels on tab close, and retains history across revisions');
} finally {
  await browser.close();
}
