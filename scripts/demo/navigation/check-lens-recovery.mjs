import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { start } from './fixture.mjs';

const origin = process.env.GITHOME_NAVIGATION_DEMO_URL ?? 'http://127.0.0.1:18437';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const lens = '[data-nav-path="src/orders/order-service.ts"] [data-reference-symbol="formatOrder"]';

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(new URL(start, origin).href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(lens, { visible: true });
  assert.match(await page.$eval(lens, item => item.textContent), /^0\+/);
  await page.click(lens);
  await page.waitForSelector('[data-reference-results]');
  assert.ok(await page.$('[data-reference-file="src/ui/order-card.tsx"]'));
  assert.equal(await page.$('[data-reference-file="src/orders/report.ts"]'), null);
  await page.waitForFunction(selector => /^7\+/.test(document.querySelector(selector)?.textContent), {}, lens);
  await page.waitForSelector('[data-reference-file="src/orders/report.ts"]');
  assert.equal((await page.$$('[data-code-reference]')).length, 7);
  console.log('✓ A slow index shows MR references first and one forbidden file preserves cross-file references');
} finally {
  await browser.close();
}
