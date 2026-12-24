import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import {
  createFixture,
  discussionPath,
  filePath,
  host,
  iid,
  mrApiPath,
  projectId,
} from '../discussion/fixture.mjs';
import { mockProxy } from '../mock-proxy.mjs';

const base = process.env.BASE ?? 'http://localhost:1420';
const fileCount = 3_000;
const lineCount = 5_000;
const largeDiff = [
  `@@ -1,${lineCount} +1,${lineCount} @@`,
  ...Array.from({ length: lineCount }, (_, i) => `-const line${i} = 'before';`),
  ...Array.from({ length: lineCount }, (_, i) => `+const line${i} = 'after';`),
].join('\n');
const files = Array.from({ length: fileCount }, (_, i) => {
  const path = i === 0 ? filePath : `src/generated/feature-${i}/index.ts`;
  return {
    old_path: path,
    new_path: path,
    diff: i === 0 ? largeDiff : '@@ -1 +1 @@\n-before\n+after',
  };
});
const discussions = Array.from({ length: 240 }, (_, i) => ({
  id: `perf-${i}`,
  individual_note: i !== 0,
  notes: [{
    id: i + 1,
    ...(i === 0 && {
      type: 'DiffNote', can_update: true, resolvable: true, resolved: false,
      position: {
        position_type: 'text', new_path: filePath, old_path: filePath, old_line: 2,
        head_sha: 'a'.repeat(40), base_sha: 'current-base', start_sha: 'current-start',
      },
    }),
    body: 'Check the updated calculation.',
    author: { id: 21, name: 'Reviewer', username: 'reviewer' },
    created_at: '2026-11-30T10:00:00Z',
    updated_at: '2026-11-30T10:00:00Z',
  }],
}));

const card = `[id="diff-file-${encodeURIComponent(`${filePath}\0${filePath}`)}"]`;
const message = 'Check this change again';
const chat = '[data-ai-mr-chat] textarea';
const fileComment = `${card} [data-review-draft="file"]`;
const lineComment = `${card} [data-review-draft="line"]`;

async function checkTyping(page, label, selector) {
  await page.waitForSelector(selector, { visible: true });
  const initial = await page.$eval(selector, (field) => {
    field.scrollIntoView({ block: 'center', behavior: 'instant' });
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
    return field.value;
  });
  const settle = () => page.evaluate(() =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await settle();

  await page.tracing.start({ categories: ['devtools.timeline'] });
  let trace;
  try {
    await page.keyboard.type(message, { delay: 24 });
    await settle();
  } finally {
    trace = await page.tracing.stop();
  }
  const { traceEvents } = JSON.parse(Buffer.from(trace).toString());
  const fullRestyles = traceEvents.filter(({ name, args }) =>
    name === 'UpdateLayoutTree' && args.elementCount >= fileCount / 2).length;
  const documentLayouts = traceEvents.filter(({ name, args }) =>
    name === 'Layout' && args.endData?.layoutRoots?.some(({ nodeName }) => nodeName === '#document')).length;

  assert.equal(await page.$eval(selector, (field) => field.value), initial + message);
  // Count broad recalculations instead of depending on a wall-clock budget.
  // Background queries may still deliver an update in the middle of typing.
  assert.ok(fullRestyles <= 2, `${label} restyled most of the MR ${fullRestyles} times while typing`);
  assert.ok(documentLayouts <= 4, `${label} laid out the document ${documentLayouts} times while typing`);
  console.log(`✓ ${label} (${fullRestyles} page-wide restyles, ${documentLayouts} document layouts for ${message.length} keystrokes)`);
}

// Desktop Chromium and system Chrome have different :has() invalidation behavior.
const desktop = process.env.GITHOME_REVIEW_ELECTRON === '1';
const browser = await puppeteer.launch(desktop ? {
  executablePath: (await import('electron')).default,
  headless: false,
  ignoreDefaultArgs: true,
  defaultViewport: null,
  args: [
    ...(process.env.BENCH_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
    fileURLToPath(new URL('./perf/electron.cjs', import.meta.url)),
  ],
} : {
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  const page = desktop
    ? await (await browser.waitForTarget(target => target.type() === 'page')).page()
    : await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1280, height: 900 });
  const fixture = createFixture();
  // The production web build calls GitLab directly, while dev and Electron use the proxy.
  await mockProxy(page, `*${host}/*`, (request) => {
    const { pathname, searchParams } = new URL(request.url());
    const respond = (response) => request.respond({
      ...response,
      headers: {
        ...response.headers,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'content-type, private-token',
      },
    });
    const json = (data) => respond({
      status: 200, contentType: 'application/json', body: JSON.stringify(data),
    });
    if (request.method() === 'OPTIONS') return respond({ status: 204 });
    if (pathname.endsWith('/diffs_batch.json')) return json({ diff_files: files });
    if (pathname.endsWith(`${mrApiPath}/diffs`)) return json(files);
    if (pathname.endsWith(`${discussionPath}/perf-0/notes/1`) && request.method() === 'PUT') {
      const note = discussions[0].notes[0];
      note.body = JSON.parse(request.postData()).body;
      return json(note);
    }
    if (pathname.endsWith(discussionPath)) {
      const start = (Number(searchParams.get('page') ?? 1) - 1) * 100;
      return json(discussions.slice(start, start + 100));
    }
    return fixture.handle({
      ...request,
      respond: (response) => respond({
        ...response, body: response.body.replaceAll('current-head', 'a'.repeat(40)),
      }),
    });
  });
  await page.evaluateOnNewDocument((host) => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'review', provider: 'gitlab', gitToken: 'fixture', gitlabUrl: `https://${host}` }],
      activeId: 'review',
    }));
    window.githomeAi = {
      status: async () => ({ installed: true, loggedIn: true }),
      subscribe: () => () => {},
    };
  }, host);
  await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((count) =>
    document.querySelectorAll('.git-diff > article').length === count, {}, fileCount);

  const select = (tab) => page.locator(`.mr-overview-segments button::-p-text(${tab})`).click();
  const open = async (selector) => {
    await page.waitForSelector(selector);
    await page.$eval(selector, (button) => button.click());
  };

  await select('Chat');
  await checkTyping(page, 'MR chat', chat);
  await select('Description');
  await select('Chat');
  assert.equal(await page.$eval(chat, (field) => field.value), message);
  await select('Description');

  await page.$eval(card, (element) => element.scrollIntoView({ block: 'start' }));
  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.activeElement.matches('.git-diff-find-bar input'));
  await page.keyboard.sendCharacter('session-state');
  await page.waitForSelector('.git-diff-search-mark--active');
  const edit = `${card} button[aria-label="Edit comment"]`;
  const editor = `${card} article textarea`;
  const original = discussions[0].notes[0].body;
  await open(edit);
  await checkTyping(page, 'edit inline comment', editor);
  assert.equal(await page.$eval(editor, (field) => field.defaultValue), original);
  await open(`${card} article button::-p-text(Cancel)`);
  await open(edit);
  await page.waitForSelector(editor);
  assert.equal(await page.$eval(editor, (field) => field.value), original);
  await page.type(editor, 'Updated ');
  const edited = await page.$eval(editor, (field) => field.value);
  assert.notEqual(edited, original);
  await open(`${card} article button::-p-text(Save)`);
  await page.waitForSelector(edit);
  assert.equal(discussions[0].notes[0].body, edited);
  await page.keyboard.press('Escape');

  await open(`${card} header button[title="File comment"]`);
  await checkTyping(page, 'file comment', `${fileComment} textarea`);
  const fileEditor = await page.waitForSelector(`${fileComment} textarea`);
  const { x, y, width, height } = await fileEditor.boundingBox();
  await page.mouse.move(x + width - 4, y + height - 4);
  await page.mouse.down();
  await page.mouse.move(x + width - 4, y + height + 28, { steps: 3 });
  await page.mouse.up();
  assert.ok((await fileEditor.boundingBox()).height > height, 'the editor is still resizable');
  await fileEditor.dispose();
  await open(`${fileComment} button::-p-text(Cancel)`);

  await open(`${card} button[title="Add a comment"]`);
  await checkTyping(page, 'line comment', `${lineComment} textarea`);
  await open(`${lineComment} button::-p-text(Cancel)`);

  await open(`${card} .git-diff-ai-button`);
  await checkTyping(page, 'inline AI thread', `${card} [data-ai-diff-thread] textarea`);

  await select('Discussion');
  await page.waitForFunction((count) =>
    document.querySelectorAll('.mr-discussion-entry').length === count, {}, discussions.length);
  await checkTyping(page, 'general comment', 'textarea[placeholder^="Write a general comment"]');
  assert.equal(await page.$eval('.workbench-main', (main) => getComputedStyle(main).padding), '0px');
  await page.locator('.workbench-tab-home').click();
  await page.waitForFunction(() => {
    const main = document.querySelector('.workbench-main');
    return main && !main.querySelector('.mr-overview-workspace') && getComputedStyle(main).padding !== '0px';
  });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
