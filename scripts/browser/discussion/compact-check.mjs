import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';
import { createFixture, host, iid, mentionedCommitHref, projectId } from './fixture.mjs';

const systemEvent = '.mr-discussion-system-event';
const eventStack = '[data-discussion-event-stack]';

export async function checkCompactDiscussion({ browser, base, check }) {
  const context = await browser.createBrowserContext();
  let scenario = 'Review settings collapse mixed routine events and survive reload';
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    await page.setViewport({ width: 1280, height: 800 });
    const fixture = createFixture();
    const [commitId, mentionId, titleId] = fixture.addRoutineUpdates();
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
    const commitRow = `[data-mr-discussion-id="${commitId}"]`;
    const titleRow = `[data-mr-discussion-id="${titleId}"]`;
    const mentionRow = `[data-mr-discussion-id="${mentionId}"]`;
    const routineStack = `[data-mr-discussion-stack~="${commitId}"][data-mr-discussion-stack~="${titleId}"] ${eventStack}`;
    await page.waitForSelector(commitRow);
    await page.waitForSelector(titleRow);
    await page.waitForSelector(mentionRow);
    const settings = 'dialog[aria-labelledby="settings-title"][open]';
    const changeReviewSetting = async (label, before) => {
      await page.locator('.workbench-header button[aria-label="Settings"]').click();
      await page.locator(`${settings} nav button::-p-text(Review)`).click();
      const toggle = `::-p-xpath(.//label[.//span[text()="${label}"]]/input)`;
      const checkbox = await page.waitForSelector(`${settings} ${toggle}`, { visible: true });
      assert.equal(await checkbox.evaluate(input => input.checked), before);
      await checkbox.click();
      await page.locator(`${settings} button[aria-label="Close settings"]`).click();
    };
    const routineSetting = 'Collapse routine discussion events';
    await changeReviewSetting(routineSetting, false);
    const summary = await page.waitForSelector(`${routineStack} summary`, { visible: true });
    assert.match(await summary.evaluate(node => node.textContent), /Routine changes.*×5/);
    assert.equal(await page.$(`${routineStack} ${systemEvent}`), null);
    await summary.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction((selector, eventSelector) => {
      const rows = [...document.querySelectorAll(`${selector}[open] ${eventSelector}`)];
      return rows.some(row => row.textContent.includes('abc123')) &&
        rows.some(row => row.textContent.includes('changed title from') &&
          [...row.querySelectorAll('code')].map(code => code.textContent).join(' → ') === 'Old → New');
    }, {}, routineStack, systemEvent);
    await page.waitForSelector(`${routineStack}[open] [data-mr-note-id="${mentionId}"] a[href="${mentionedCommitHref}"]`, { visible: true });
    assert.ok(await page.$(`[data-mr-discussion-id="105"]`));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await openDiscussion();
    await page.waitForSelector(routineStack);
    await changeReviewSetting(routineSetting, true);
    await page.waitForSelector(commitRow);
    await page.waitForSelector(titleRow);
    await page.waitForSelector(mentionRow);
    check(scenario, true);

    scenario = 'Review settings hide resolved discussion threads and survive reload';
    const hideSetting = 'Hide resolved threads in discussions';
    const resolvedRow = '[data-mr-discussion-id="93"]';
    const openRow = '[data-mr-discussion-id="91"]';
    const otherOpenRow = '[data-mr-discussion-id="92"]';
    const commentRow = '[data-mr-discussion-id="95"]';
    await page.waitForSelector(`${resolvedRow} .mr-discussion-resolved`, { visible: true });
    await changeReviewSetting(hideSetting, false);
    await page.waitForSelector(resolvedRow, { hidden: true });
    assert.equal(await page.$(resolvedRow), null);
    for (const selector of [openRow, otherOpenRow, commentRow, commitRow]) {
      await page.waitForSelector(selector, { visible: true });
    }

    await page.locator(`${openRow} ::-p-aria([name="Resolve thread"][role="button"])`).click();
    await page.waitForSelector(openRow, { hidden: true });
    assert.equal(await page.$(openRow), null);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await openDiscussion();
    await page.waitForSelector(otherOpenRow, { visible: true });
    assert.equal(await page.$(resolvedRow), null);
    assert.equal(await page.$(openRow), null);
    await changeReviewSetting(hideSetting, true);
    for (const selector of [resolvedRow, openRow]) {
      await page.waitForSelector(`${selector} .mr-discussion-resolved`, { visible: true });
    }
    check(scenario, true);
  } catch (error) {
    check(scenario, false, error.stack ?? error.message);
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
    await checkCompactDiscussion({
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
