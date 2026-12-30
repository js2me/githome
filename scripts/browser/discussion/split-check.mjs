import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { mockProxy } from '../mock-proxy.mjs';
import { createFixture, filePath, host, iid, projectId } from './fixture.mjs';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8_000);
  await page.setViewport({ width: 1280, height: 800 });
  await mockProxy(page, `*/git-proxy/${host}/*`, createFixture({ secondFile: true }).handle);
  await page.evaluateOnNewDocument(host => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:connections', JSON.stringify({
      items: [{ id: 'split', provider: 'gitlab', gitToken: 'mock-token', gitlabUrl: `https://${host}` }],
      activeId: 'split',
    }));
  }, host);
  const base = process.env.BASE ?? 'http://localhost:1420';
  await page.goto(`${base}/repository/${projectId}/merge-requests/${iid}?file=${encodeURIComponent(filePath)}`);

  const toggle = 'button[aria-label="Side-by-side"]';
  const split = '[data-split-diff]';
  await page.waitForFunction(selector => document.querySelectorAll(selector).length === 2, {}, toggle);
  assert.deepEqual(await page.$$eval(toggle, buttons => buttons.map(button => button.getAttribute('aria-pressed'))), ['false', 'false']);
  await page.locator(toggle).click();
  await page.waitForFunction(selector => document.querySelectorAll(selector).length === 2, {}, split);
  assert.deepEqual(await page.$$eval(toggle, buttons => buttons.map(button => button.getAttribute('aria-pressed'))), ['true', 'true']);
  assert.equal(await page.$('dialog:modal'), null);
  assert.equal(await page.$(`${split} button[aria-label="Previous version"]`), null);
  assert.ok(await page.$$eval(`${split} thead`, headers => headers.every(header => header.offsetHeight <= 1)));
  assert.equal(await page.$$eval(`${split} tbody`, bodies =>
    bodies.filter(body => [...body.querySelectorAll('.git-diff-split-placeholder')]
      .some(cell => getComputedStyle(cell).backgroundImage.startsWith('repeating-linear-gradient('))).length), 2);

  await page.locator(`${split} [data-split-diff-gap="top"] button`).click();
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('// setup line 100'), {}, split);

  const line = await page.waitForFunction(selector => [...document.querySelectorAll(`${selector} [data-diff-review-unit]`)]
    .find(row => row.textContent.includes('clearSessionOnSignOut')), {}, split);
  const number = await line.asElement().$('.git-diff-line-num');
  const comment = await number.$('.git-diff-comment-button:not(.git-diff-ai-button)');
  assert.ok(comment, 'The added line offers a comment action');
  assert.equal(await comment.evaluate(button => button.offsetParent?.classList.contains('git-diff-line-num')), true);
  await number.hover();
  await page.waitForFunction(button => Number(getComputedStyle(button).opacity) > 0.9, {}, comment);
  const { rowHeight, lineHeight, buttonOffset } = await comment.evaluate(button => ({
    rowHeight: button.closest('[data-diff-review-unit]').getBoundingClientRect().height,
    lineHeight: parseFloat(getComputedStyle(button.offsetParent).lineHeight),
    buttonOffset: button.offsetTop,
  }));
  assert.ok(rowHeight > lineHeight * 1.5, 'The fixture line wraps');
  assert.ok(Math.abs(buttonOffset - lineHeight / 2) < 1, 'The comment action is centered on the first visual line');
  await comment.click();
  await page.waitForSelector(`${split} [data-diff-row-id^="comment-form:"]`, { visible: true });
  const buttons = await page.$$(toggle);
  await buttons[1].evaluate(button => button.scrollIntoView({ block: 'center' }));
  await buttons[1].click();
  await page.waitForFunction(selector => document.querySelectorAll(selector).length === 0, {}, split);
  assert.deepEqual(await page.$$eval(toggle, buttons => buttons.map(button => button.getAttribute('aria-pressed'))), ['false', 'false']);
  await page.click(toggle);
  await page.waitForFunction(selector => document.querySelectorAll(selector).length === 2, {}, split);
  console.log('Side-by-side starts disabled, toggles both files inline, and supports a line comment without a modal.');
} finally {
  await browser.close();
}
