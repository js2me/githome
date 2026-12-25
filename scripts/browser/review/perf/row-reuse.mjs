// Run against a local preview with BASE=http://127.0.0.1:4173.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { card, configureReview, route } from '../../../latency/fixture.mjs';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--disable-dev-shm-usage'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1460, height: 930 });
  await configureReview(page);
  await page.goto((process.env.BASE ?? 'http://127.0.0.1:4173') + route);
  const list = card + ' .git-diff-virtual-rows';
  const editor = list + ' [data-review-draft="line"] textarea';
  const comment = '.git-diff-comment-button:not(.git-diff-ai-button)';
  const move = async (fraction) => {
    await page.$eval(list, async (root, ratio) => {
      // Let ResizeObserver apply the last editor or thread height before computing the jump.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const rect = root.getBoundingClientRect();
      window.scrollBy({ top: rect.top + rect.height * ratio - innerHeight / 2, behavior: 'instant' });
    }, fraction);
    await page.waitForFunction((selector, target) => {
      const root = document.querySelector(selector);
      const rect = root.getBoundingClientRect();
      const row = document.elementFromPoint(rect.left + rect.width / 2, innerHeight / 2)?.closest('[data-index]');
      return row && root.contains(row) && Math.abs(Number(row.dataset.index) - target) < 12;
    }, {}, list, 10_000 * fraction);
  };
  await page.waitForSelector(list + ' .git-diff-token');
  // Let the initial discussion and patch requests finish before checking row identity.
  await page.waitForNetworkIdle();
  await move(0.1);
  const shared = await page.evaluateHandle(selector => new Map(
    [...document.querySelector(selector).children].map(el => [el, el.dataset.index]),
  ), list);
  const firstIndex = await shared.evaluate(rows => rows.values().next().value);
  await page.evaluate(() => window.scrollBy({ top: 480, behavior: 'instant' }));
  await page.waitForFunction((selector, start) =>
    document.querySelector(selector).firstElementChild.dataset.index !== start, {}, list, firstIndex);
  const reused = await page.$eval(list, (root, previous) => {
    const indexes = new Set(previous.values());
    let count = 0;
    for (const row of root.children) {
      const index = row.dataset.index;
      const old = previous.get(row);
      if (old && old !== index) count++;
      if (indexes.has(index) && old !== index) throw Error('An overlapping row was replaced');
    }
    return count;
  }, shared);
  assert.ok(reused > 0, 'At least one outgoing row should be reused');
  console.log('✓ Overlapping rows survive and outgoing code rows are reused');

  await move(0.2);
  const selected = await page.$eval(list, (root, previous, selector) => {
    const row = root.children[Math.floor(root.children.length / 2)];
    if (!previous.has(row) || previous.get(row) === row.dataset.index) throw Error('Expected a recycled target');
    const code = row.querySelector('code');
    const number = code.dataset.navLine;
    if (code.textContent !== "const line" + (number - 1) + " = 'before';") throw Error('Stale line text');
    row.querySelector(selector).click();
    return number;
  }, shared, comment);
  await shared.dispose();
  const input = await page.waitForSelector(editor, { visible: true });
  await input.type('Keep this draft');
  await move(0.4);
  assert.equal(await input.evaluate((el, number) =>
    el.isConnected && el.value === 'Keep this draft' && document.activeElement === el &&
    el.closest('[data-diff-row-id]').dataset.diffRowId.endsWith(':old:' + number) &&
    el.closest('[data-index]').querySelector('code').dataset.navLine === number, selected), true);
  console.log('✓ A comment targets the new line and retains its draft and focus offscreen');
  await input.evaluate(el => [...el.closest('[data-review-draft]').querySelectorAll('button')]
    .find(b => b.textContent.trim() === 'Cancel').click());
  await page.waitForSelector(editor, { hidden: true });

  const thread = list + ' [data-ai-diff-thread]';
  const anchor = await page.$eval(list, root => {
    const row = root.children[Math.floor(root.children.length / 2)];
    row.querySelector('.git-diff-ai-button').click();
    return row.querySelector('code').dataset.navLine;
  });
  await page.waitForSelector(thread, { visible: true });
  await move(0.3);
  await move(0.4);
  await page.waitForSelector(thread, { visible: true });
  await page.$eval(thread, (el, number) => {
    const row = el.closest('[data-index]');
    if (!el.querySelector('header').textContent.includes('Line −' + number) ||
        row.querySelector('code').dataset.navLine !== number ||
        row.querySelector('.git-diff-ai-button').getAttribute('aria-expanded') !== 'true')
      throw Error('The AI discussion moved to another line');
    el.querySelector('header button').click();
  }, anchor);
  await page.waitForSelector(thread, { hidden: true });
  console.log('✓ An AI discussion returns to its original line after scrolling away and back');

  const removed = await page.evaluateHandle(selector => new Set(
    document.querySelector(selector).querySelectorAll('code[data-nav-side="old"]'),
  ), list);
  for (const ratio of [0.5, 0.7, 0.6, 0.5, 0.12]) {
    await move(ratio);
    await page.$eval(list, root => {
      let last = -1;
      for (const row of root.children) {
        const index = Number(row.dataset.index);
        const code = row.querySelector('code');
        const before = code.dataset.navSide === 'old';
        const number = Number(code.dataset.navLine);
        const expected = 'const line' + (number - 1) + " = '" + (before ? 'before' : 'after') + "';";
        const line = row.querySelector('[data-diff-review-unit]');
        const label = line.querySelectorAll('.git-diff-line-num')[before ? 0 : 1];
        const style = before ? 'removed' : 'added';
        // One hunk header and one inline discussion precede these lines.
        if (index <= last || index !== number + (before ? 1 : 5001) ||
            code.textContent !== expected ||
            !code.parentElement.classList.contains('git-diff-code--' + style) ||
            !line.querySelector('.git-diff-prefix--' + style) ||
            !label.classList.contains(before ? 'git-diff-line-num--old-removed' : 'git-diff-line-num--new-added') ||
            label.firstChild?.textContent !== String(number) ||
            row.firstElementChild.dataset.diffRowId !== line.dataset.diffReviewUnit ||
            line.dataset.diffReviewUnit !== line.dataset.diffRowId ||
            line.querySelector('.git-diff-prefix').textContent !== (before ? '-' : '+'))
          throw Error('Inconsistent line at index ' + index);
        last = index;
      }
    });
    if (ratio === 0.7) {
      assert.ok(await removed.evaluate(nodes =>
        [...nodes].some(node => node.isConnected && node.dataset.navSide === 'new')),
      'A previously removed line should now render an addition');
    }
  }
  await removed.dispose();
  console.log('✓ DOM order, line numbers, content, review IDs and change types stay aligned in both directions');

  await page.keyboard.down('Control');
  await page.keyboard.press('f');
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.activeElement.matches('.git-diff-find-bar input'));
  await page.keyboard.type('line1000 =');
  for (const [i, side] of ['old', 'new', 'old'].entries()) {
    if (i) await page.keyboard.press('Enter');
    await page.waitForFunction((selector, expected) => {
      const mark = document.querySelector(selector + ' .git-diff-search-mark--active');
      const code = mark?.closest('code');
      const status = document.querySelector('.git-diff-find-bar [role=status]')?.textContent;
      return status === (expected === 'old' ? '1 / 2' : '2 / 2') &&
        code?.dataset.navSide === expected && code.dataset.navLine === '1001' &&
        Math.abs(mark.getBoundingClientRect().top - innerHeight / 2) < 30 &&
        mark.textContent === 'line1000 =';
    }, {}, list, side);
  }
  console.log('✓ Enter cycles between the correct old and new lines after recycling');

  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.sendCharacter('const line1');
  // Results are published before the debounced jump to the first match.
  await page.waitForFunction(() => {
    const mark = document.querySelector('.git-diff-search-mark--active');
    return document.querySelector('.git-diff-find-bar [role=status]')?.textContent === '1 / 2222' &&
      mark?.closest('code')?.dataset.navLine === '2' &&
      Math.abs(mark.getBoundingClientRect().top - innerHeight / 2) < 30;
  });
  for (const ratio of [0.15, 0.17, 0.65, 0.16]) {
    await move(ratio);
    await page.$eval(list, root => {
      const matches = CSS.highlights.get('githome-diff-find');
      const codes = new Set(root.querySelectorAll('code'));
      if (!matches?.size || matches.size !== codes.size)
        throw Error('Expected one highlight per code line, got ' + matches?.size + ' for ' + codes.size);
      for (const match of matches) {
        const range = new Range();
        range.setStart(match.startContainer, match.startOffset);
        range.setEnd(match.endContainer, match.endOffset);
        const code = match.startContainer.parentElement.closest('code');
        if (!codes.delete(code) || range.toString() !== 'const line1') throw Error('Stale highlight');
      }
    });
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.git-diff-find-bar') &&
    !document.querySelector('.git-diff-search-mark--active') && !CSS.highlights.has('githome-diff-find'));
  assert.deepEqual(errors, []);
  console.log('✓ Inactive search highlights follow reused code nodes and clear on Escape');
} finally {
  await browser.close();
}
