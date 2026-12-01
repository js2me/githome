import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';
import { body, createFixture, discussionPath, filePath, host, iid, lineChange, oldFilePath, projectId } from './fixture.mjs';

const diffRow = '[data-discussion-diff-line]';
const selectedRow = `${diffRow}[data-selected="true"]`;
const fileLabel = '.mr-discussion-diff-path';
const hintSelector = '[data-diff-thread-version-hint]';
const exactButton = (label) => `::-p-aria([name=${JSON.stringify(label)}][role="button"])`;
const clickButton = async (item, label) => {
  const button = await item.waitForSelector(exactButton(label), { visible: true });
  await button.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await button.click();
};

export async function checkDiscussion({ browser, base, check }) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const fixture = createFixture();
  const errors = [];
  let step = 'open the merge request';
  try {
    page.setDefaultTimeout(8_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
    });
    await page.setViewport({ width: 1280, height: 800 });
    await mockProxy(page, `*/git-proxy/${host}/*`, fixture.handle);
    await page.evaluateOnNewDocument(host => {
      localStorage.setItem('githome.language', 'en');
      localStorage.setItem('githome:connections', JSON.stringify({
        items: [{ id: 'discussion', provider: 'gitlab', gitToken: 'mock-token', gitlabUrl: `https://${host}` }],
        activeId: 'discussion',
      }));
    }, host);
    await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });
    const openDiscussion = () => page.locator('.mr-overview-segments button::-p-text(Discussion)').click();
    await openDiscussion();

    const inspect = (text, selector) => page.waitForFunction((text, selector) => {
      const item = [...document.querySelectorAll('.mr-discussion-thread')]
        .find(item => [...item.querySelectorAll('p')].some(p => p.textContent === text));
      if (item?.querySelector(selector)) return item;
    }, {}, text, selector).then(handle => handle.asElement());

    step = 'show context and the selected lines for a current multiline review';
    const current = await inspect(body.current, selectedRow);
    const snippet = item => item.$$eval(selectedRow, rows => rows.map(row => ({
      numbers: [...row.querySelectorAll('.mr-discussion-diff-number')].map(cell => cell.textContent),
      code: row.querySelector('code')?.textContent,
    })));
    assert.ok((await current.$eval(fileLabel, label => label.textContent)).includes(filePath));
    const currentRows = await snippet(current);
    assert.deepEqual(currentRows.map(row => row.numbers), [['', '201'], ['', '202']]);
    assert.match(currentRows[0].code, /useCurrentSession/);
    assert.match(currentRows[1].code, /clearSessionOnSignOut/);
    assert.match(await current.$eval(diffRow, row => row.textContent), /current context/);
    const wholeFile = await inspect(body.file, diffRow);
    assert.equal(await wholeFile.$(selectedRow), null);
    assert.match(await wholeFile.evaluate(item => item.textContent), /useCurrentSession/);

    step = 'use the original diff and old-side line numbers on historical threads';
    const historical = await inspect(body.historical, selectedRow);
    const renamedPath = await historical.$eval(fileLabel, label => label.textContent);
    assert.ok(renamedPath.includes(oldFilePath) && renamedPath.includes(filePath));
    assert.match(await historical.evaluate(item => item.textContent), /Older diff version/);
    assert.doesNotMatch(await historical.evaluate(item => item.textContent), /useCurrentSession/);
    const historicalRows = await snippet(historical);
    assert.deepEqual(historicalRows, [{ numbers: ['18', ''], code: 'skipLegacySessionChecks();' }]);
    await historical.waitForSelector(hintSelector);
    const secondHistorical = await inspect(body.secondHistorical, selectedRow);
    const [contextRow] = await snippet(secondHistorical);
    assert.deepEqual(contextRow.numbers, ['19', '27']);
    assert.match(contextRow.code, /auditHistoricalSession/);
    assert.equal(fixture.historyReads.length, 1, 'threads on the same historical version share one diff fetch');

    step = 'preserve unavailable, general and system notes';
    const unavailable = await inspect(body.unavailable, fileLabel);
    assert.ok((await unavailable.$eval(fileLabel, label => label.textContent)).includes(filePath));
    await page.waitForFunction(item => item.textContent.includes('Diff context is unavailable for this thread.'), {}, unavailable);
    assert.equal(await unavailable.$(selectedRow), null);
    const general = await inspect(body.general, 'p');
    assert.equal(await general.$(fileLabel), null);
    await page.locator(`.mr-overview-content ::-p-text(${body.system})`).wait();

    step = 'keep the file card inside the mobile viewport';
    await page.setViewport({ width: 360, height: 800 });
    await page.waitForFunction(item => {
      const end = item.getBoundingClientRect().right;
      const { clientWidth, scrollWidth } = document.documentElement;
      return end <= clientWidth + 1 && scrollWidth <= clientWidth + 1;
    }, {}, current);
    await page.setViewport({ width: 1280, height: 800 });

    step = 'collapse the thread, then reply to it';
    await clickButton(current, 'Collapse thread');
    await page.waitForFunction((item, text) => !item.innerText.includes(text), {}, current, body.current);
    await clickButton(current, 'Expand thread');
    await clickButton(current, 'Reply');
    const replyInput = await current.waitForSelector('textarea[placeholder="Write a reply…"]', { visible: true });
    await replyInput.type(body.reply);
    await clickButton(current, 'Reply');
    await page.waitForFunction((item, text) => item.innerText.includes(text), {}, current, body.reply);

    step = 'resolve and reopen the same thread';
    await clickButton(current, 'Resolve thread');
    await page.waitForFunction(item => item.innerText.includes('Thread resolved'), {}, current);
    await clickButton(current, 'Expand thread');
    await clickButton(current, 'Reopen thread');
    await page.waitForFunction(item => !item.innerText.includes('Thread resolved'), {}, current);
    assert.deepEqual(fixture.writes, [
      { method: 'POST', path: `${discussionPath}/91/notes`, payload: { body: body.reply } },
      { method: 'PUT', path: `${discussionPath}/91`, payload: { resolved: true } },
      { method: 'PUT', path: `${discussionPath}/91`, payload: { resolved: false } },
    ]);

    step = 'open the historical file in Changes without changing the current thread context';
    await clickButton(historical, 'View in Changes');
    await page.waitForFunction(file => {
      const query = new URLSearchParams(location.search);
      return query.get('version') === '40' && query.get('file') === file;
    }, {}, filePath);
    await page.waitForFunction(() => document.querySelector('.git-diff')?.innerText.includes('skipLegacySessionChecks'));
    await openDiscussion();
    assert.match((await snippet(await inspect(body.current, selectedRow)))[0].code, /useCurrentSession/);

    step = 'show GitLab’s actual line history in Changes and open the linked version';
    const hint = await page.waitForSelector(`.git-diff-discussion ${hintSelector}`);
    assert.ok(await hint.evaluate((node, text) => node.closest('.git-diff-discussion').innerText.includes(text), body.historical));
    const hintText = await hint.evaluate(node => node.textContent);
    assert.ok(hintText.includes(`${lineChange.author.name} changed this line in`));
    assert.equal(await hint.$eval('time', node => node.getAttribute('datetime')), lineChange.date);
    assert.equal(await hint.$eval('time', node => node.textContent), '3 hours ago');
    const versionLink = await hint.$('a');
    assert.equal(await versionLink.evaluate(node => node.textContent), `version ${lineChange.versionNumber} of the diff`);
    await versionLink.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await versionLink.click();
    await page.waitForFunction((file, version) => {
      const query = new URLSearchParams(location.search);
      return query.get('version') === String(version) && query.get('file') === file;
    }, {}, filePath, lineChange.versionId);
    await page.waitForFunction(() => document.querySelector('.git-diff')?.innerText.includes('useCurrentSession'));
    assert.deepEqual(errors, []);
    check('Discussion shows the original diff, supports thread actions and links to the line change in Changes', true);
  } catch (error) {
    const visibleText = await page.evaluate(() => {
      const current = [...document.querySelectorAll('.mr-discussion-thread')]
        .find(thread => thread.querySelector('.mr-discussion-diff-tag')?.textContent?.includes('201'));
      return current?.innerText.slice(-500) ?? document.body.innerText.slice(0, 500);
    }).catch(() => '');
    check(`Discussion can ${step}`, false, [error.message, visibleText, ...errors].filter(Boolean).join('\n'));
  } finally {
    await context.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    await checkDiscussion({
      browser,
      base: process.env.BASE ?? 'http://localhost:1420',
      check(label, passed, details) {
        if (passed) console.log(`✓ ${label}`);
        else {
          console.error(`✗ ${label}\n${details}`);
          process.exitCode = 1;
        }
      },
    });
  } finally {
    await browser.close();
  }
}
