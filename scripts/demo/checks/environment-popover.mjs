import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

// Run against a disposable demo. This smoke test re-runs a deployment.
const base = process.env.BASE ?? 'http://127.0.0.1:18436';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1536, height: 900 });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const route = '/repository/77/merge-requests/156';
  const trigger = '.mr-pipeline-environment a[href^="/repository/77/environments/462497"]';
  const panel = '.mr-environment-history-popover:popover-open';
  const table = panel + ' table';
  const firstId = (id) => page.waitForFunction((selector, value) =>
    document.querySelector(selector)?.textContent.trim() === String(value),
  {}, table + ' tbody tr:first-child td:nth-child(2)', id);

  await page.goto(base + route, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(trigger, { visible: true });
  await page.click(trigger);
  await page.waitForSelector(table, { visible: true });
  assert.equal(new URL(page.url()).pathname, route);
  assert.equal(await page.$$eval(table + ' th', (headers) => headers.length), 8);
  const geometry = await page.evaluate((panelSelector, triggerSelector) => {
    const popup = document.querySelector(panelSelector).getBoundingClientRect();
    const anchor = document.querySelector(triggerSelector).getBoundingClientRect();
    return { width: popup.width, height: popup.height, distance: Math.min(Math.abs(popup.top - anchor.bottom), Math.abs(popup.bottom - anchor.top)), overlap: popup.left < anchor.right && popup.right > anchor.left };
  }, panel, trigger);
  assert.ok(geometry.width <= 540 && geometry.height <= 340 && geometry.distance <= 7 && geometry.overlap, JSON.stringify(geometry));
  await firstId(73);
  assert.equal(await page.$eval(table + ' tbody tr:first-child td:nth-child(5)', (cell) => cell.innerText.includes('#53786127')), true);
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT });
  console.log('Eight-column deployment table opens without leaving the MR');

  await page.click(panel + ' button[aria-label="По убыванию"]');
  await firstId(50);
  await page.select(panel + ' select', 'finished');
  await firstId(50);
  assert.equal(await page.$$eval(table + ' tbody tr td:nth-child(7) time', (times) => times.length),
    await page.$$eval(table + ' tbody tr', (rows) => rows.length));
  await page.click(panel + ' button[aria-label="По возрастанию"]');
  await firstId(73);
  console.log('Created/finished sorting and both directions');

  await page.click(table + ' tbody tr:first-child button[aria-label="Откатить окружение"]');
  const request = page.waitForRequest((request) => request.method() === 'POST' &&
    new URL(request.url()).pathname.endsWith('/jobs/415226708/retry'));
  await page.click(panel + ' button::-p-text(Подтвердить)');
  await request;
  await page.waitForFunction((selector) => Number(document.querySelector(selector)?.textContent.trim()) > 73,
    {}, table + ' tbody tr:first-child td:nth-child(2)');
  assert.equal(new URL(page.url()).pathname, route);
  console.log('Rollback uses the deployment job and refreshes the table');

  await page.keyboard.press('Escape');
  await page.waitForFunction((selector) => document.querySelector(selector)?.getAttribute('aria-expanded') === 'false', {}, trigger);
  await page.click(trigger);
  await page.waitForSelector(table);
  await page.mouse.click(3, 90);
  await page.waitForFunction((selector) => document.querySelector(selector)?.getAttribute('aria-expanded') === 'false', {}, trigger);
  console.log('Dismisses on Escape and outside click');

  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.waitForSelector(trigger, { visible: true });
  await page.tap(trigger);
  await page.waitForSelector(table, { visible: true });
  assert.ok(await page.$eval(panel, (element) => element.getBoundingClientRect().width <= innerWidth));
  assert.ok(await page.$eval(panel + ' .deployment-table-scroll', (region) =>
    region.scrollWidth <= region.clientWidth + 1 && region.scrollHeight > region.clientHeight));
  assert.deepEqual(errors, []);
  console.log('Mobile popover stays on screen and only the list scrolls');
} finally {
  await browser.close();
}
