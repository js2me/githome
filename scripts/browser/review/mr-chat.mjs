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
const starAnimation = (icon) => getComputedStyle(icon.querySelector('.ai-agent-icon-star')).animationName;
const fixture = createFixture();
let head = 'a'.repeat(40);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.setViewport({ width: 1366, height: 920 });
  await mockProxy(page, `*/git-proxy/${host}/*`, (request) =>
    fixture.handle({
      ...request,
      respond: (response) =>
        request.respond({
          ...response,
          body: response.body.replaceAll('current-head', head).replaceAll('older-head', 'c'.repeat(40)),
        }),
    }),
  );
  await page.evaluateOnNewDocument((host) => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'review', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: `https://${host}` }],
      activeId: 'review',
    }));
    window.aiRequests = [];
    const listeners = new Set();
    window.githomeAi = {
      status: async () => ({ installed: true, loggedIn: true }),
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      cancel: async () => window.finishChat({ status: 'cancelled' }),
      run: async (request) => {
        window.aiRequests.push(request);
        for (const listener of listeners) {
          listener({ requestId: request.requestId, type: 'running' });
          listener({ requestId: request.requestId, type: 'delta', delta: 'Reading the review' });
        }
        return new Promise((resolve) => { window.finishChat = resolve; });
      },
    };
  }, host);

  const select = (tab) => page.locator(`.mr-overview-segments button::-p-text(${tab})`).click();
  const send = async (text) => {
    await page.locator(question).fill(text);
    await page.locator(`${chat} button[type=submit]`).click();
    await page.waitForFunction(() => window.aiRequests.length === 1);
    return page.evaluate(() => {
      const { attachments, ...request } = window.aiRequests[0];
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
  const first = await send('Summarize the merge request.');
  await page.waitForSelector(`${threadIcon}[data-active="true"]`);
  assert.equal(await page.$eval(threadIcon, starAnimation), 'ai-agent-shimmer');
  assert.equal(await page.$eval(tabIcon, starAnimation), 'ai-agent-shimmer');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  assert.equal(await page.$eval(threadIcon, starAnimation), 'none');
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
  assert.equal(first.canEdit, undefined);
  assert.equal(first.canPublishComment, undefined);

  await select('Discussion');
  await page.waitForSelector(chat, { hidden: true });
  assert.equal(await page.$eval(tabIcon, starAnimation), 'ai-agent-shimmer');
  await answer('Review-wide summary');
  await select('Chat');
  await page.waitForFunction((chat) => document.querySelector(chat)?.textContent.includes('Review-wide summary'), {}, chat);

  assert.equal(await page.$eval(threadIcon, starAnimation), 'none');
  assert.equal(await page.$eval(tabIcon, starAnimation), 'none');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await select('Chat');
  await page.waitForFunction((chat) => document.querySelector(chat)?.textContent.includes('Review-wide summary'), {}, chat);
  assert.match(await page.$eval(chat, (panel) => panel.textContent), /screenshot.png.*comment-video.webm/);
  head = 'b'.repeat(40);
  const followup = await send('What changed in the new revision?');
  assert.equal(followup.workspace.revision, head);
  assert.equal(followup.threadId, undefined);
  assert.deepEqual(JSON.parse(followup.context).conversationHistory, [
    { question: 'Summarize the merge request.', answer: 'Review-wide summary' },
  ]);
  await answer('Updated review summary');
  await page.waitForSelector(question);
  assert.deepEqual(fixture.writes, []);
  console.log('✓ MR chat uses the latest diff, survives tab changes and reload, and retains history across revisions');
} finally {
  await browser.close();
}
