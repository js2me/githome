import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { start } from './fixture.mjs';

const origin = process.env.GITHOME_NAVIGATION_DEMO_URL ?? 'http://127.0.0.1:18433';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const colorScheme = process.env.GITHOME_NAVIGATION_DEMO_SCHEME ?? 'light';
const dialog = '[data-definition-preview]';
const referencesTab = `${dialog} [data-definition-tab="references"]`;
const referenceRow = `${dialog} [data-code-reference]`;
const ordersDiff = '[data-nav-path="src/orders/order-service.ts"]';
const orderCardDiff = '[data-nav-path="src/ui/order-card.tsx"]';

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: colorScheme }]);
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(new URL(start, origin).href, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready);

  const lensFor = name => `${ordersDiff} [data-reference-lens][data-reference-symbol="${name}"]`;
  for (const [name, count] of [['Order', 8], ['OrderService', 6], ['formatOrder', 7]]) {
    const lens = lensFor(name);
    await page.waitForSelector(lens, { visible: true });
    assert.equal(await page.$eval(lens, node => Number.parseInt(node.textContent, 10)), count);
    const { position, height, hiddenHeight, fontDelta } = await page.$eval(lens, button => {
      const overlay = button.parentElement;
      const row = overlay.closest('[data-diff-row-id]');
      const { position, fontSize } = getComputedStyle(overlay);
      const parentFontSize = Number.parseFloat(getComputedStyle(overlay.parentElement).fontSize);
      const previousSize = Math.max(7, Math.min(10, parentFontSize * 0.62));
      const fontDelta = Number.parseFloat(fontSize) - previousSize;
      const height = row.getBoundingClientRect().height;
      overlay.style.display = 'none';
      const hiddenHeight = row.getBoundingClientRect().height;
      overlay.style.removeProperty('display');
      return { position, height, hiddenHeight, fontDelta };
    });
    assert.equal(position, 'absolute');
    assert.equal(height, hiddenHeight);
    assert.ok(Math.abs(fontDelta - 2) < 0.02, `Expected +2 px, got ${fontDelta}`);
  }

  const formatLens = lensFor('formatOrder');
  assert.deepEqual(await page.$eval(formatLens, button => {
    const { fontStyle, opacity } = getComputedStyle(button);
    return { fontStyle, opacity };
  }), { fontStyle: 'italic', opacity: '0.7' });
  await page.hover(formatLens);
  assert.equal(await page.$eval(formatLens, button => getComputedStyle(button).opacity), '1');
  await page.click(formatLens);
  await page.waitForSelector(`${referencesTab}[aria-selected="true"]`);
  await page.waitForSelector(referenceRow);
  assert.equal((await page.$$(referenceRow)).length, 7);
  assert.equal((await page.$$(`${dialog} [data-reference-file]`)).length, 3);
  assert.ok(await page.$(`${referenceRow} mark`));
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true });

  const newCode = `${orderCardDiff} code[data-nav-side="new"]`;
  async function showReferences(line, symbol) {
    const code = `${newCode}[data-nav-line="${line}"]`;
    const { x, y } = await page.$eval(code, (node, word) => {
      node.scrollIntoView({ block: 'center' });
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const texts = [];
      while (walker.nextNode()) texts.unshift(walker.currentNode);
      for (const text of texts) {
        const offset = text.data.lastIndexOf(word);
        if (offset === -1) continue;
        const range = document.createRange();
        range.setStart(text, offset);
        range.setEnd(text, offset + word.length);
        const box = range.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }
      throw new Error(`Symbol ${word} is missing from ${node.textContent}`);
    }, symbol);
    await page.mouse.click(x, y);
    await page.waitForSelector(referencesTab);
    await page.click(referencesTab);
    await page.waitForSelector(referenceRow);
    return page.$$eval(referenceRow, rows => rows.map(row => row.getAttribute('aria-label')));
  }

  const methodReferences = await showReferences(7, 'getEstimate');
  assert.equal(methodReferences.length, 3);
  for (const path of ['src/orders/dashboard.ts', 'src/orders/report.ts', 'src/ui/order-card.tsx']) {
    assert.ok(methodReferences.some(text => text.includes(path)), path);
  }
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true });

  const propertyReferences = await showReferences(8, 'status');
  assert.ok(propertyReferences.some(text => text.includes('src/orders/report.ts')));
  assert.ok(propertyReferences.some(text => text.includes('src/orders/order-service.ts')));
  assert.ok(!propertyReferences.some(text => text.includes('src/support/ticket.ts')));

  const reportReference = await page.$$eval(referenceRow, nodes =>
    nodes.findIndex(node => node.closest('[data-reference-file]')?.dataset.referenceFile === 'src/orders/report.ts'),
  );
  await (await page.$$(referenceRow))[reportReference].click();
  const line = '6';
  const openInFiles = `${dialog} header a`;
  await page.waitForFunction((selector, expectedLine) => {
    const url = document.querySelector(selector)?.href;
    if (!url) return false;
    const query = new URL(url).searchParams;
    return query.get('file') === 'src/orders/report.ts' && query.get('lines') === `L${expectedLine}`;
  }, {}, openInFiles, line);
  await page.click(openInFiles);
  await page.waitForSelector(`[data-source-linked-line][data-source-line="${line}"]`);
  assert.deepEqual(errors, []);

  console.log('✓ Inline counts, cross-file method and property references, and Files navigation');
} finally {
  await browser.close();
}
