import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

export const checkFallbackPriority = async ({ page, goto, data, setFixture, card, row }) => {
  data.files = data.files.map(file => ({
    ...file,
    old_path: 'priority/' + file.old_path,
    new_path: 'priority/' + file.new_path,
  }));
  const [first, second, target] = data.files.map(file => file.new_path);
  const background = new Set();
  const baseGate = Promise.withResolvers();
  const headGate = Promise.withResolvers();
  const otherGate = Promise.withResolvers();
  data.files = data.files.map(file => ({ ...file, diff: '', collapsed: true, added_lines: 1, removed_lines: 1 }));
  setFixture({
    ...data,
    rawFile: async (path, ref) => {
      if (path === first || path === second) {
        background.add(`${path}:${ref}`);
        const gate = path !== first ? otherGate : ref === 'base-sha' ? baseGate : headGate;
        await gate.promise;
        if (ref === 'head-sha') {
          return Array.from({ length: 30 }, (_, i) => `export const background${i} = ${i};\n`).join('');
        }
      } else if (path !== target) return;
      if (ref === 'base-sha') return 'export const priorityBefore = 1;\n';
      return 'export const priorityAfter = 2;\n' + Array.from({ length: 100 }, (_, i) =>
        `export const selected${i} = ${i};\n`).join('');
    },
  });

  try {
    await goto();
    const targetRow = `${row}[title="${target}"]`;
    await page.waitForSelector(targetRow);
    const until = performance.now() + 5000;
    while (background.size < 2 && performance.now() < until) await delay(20);
    assert.equal(background.size, 2, 'both background slots are busy');
    await page.$eval(targetRow, button => button.click());
    // Keep one in-flight request and all other background requests blocked.
    // Both selected revisions must use the released slot ahead of the queue.
    baseGate.resolve();
    await page.waitForFunction(id =>
      document.getElementById(id)?.querySelector('.git-diff-code code') &&
      document.getElementById(id).textContent.includes('priorityAfter'),
    { timeout: 10000 }, card(target));
    console.log('Selected patch rendered while background fetches were blocked');

    // Deliver the patches above the selected file after the old 300 ms jump window.
    await delay(400);
    const position = (id) => page.evaluate(id => {
      const top = document.getElementById(id).getBoundingClientRect().top;
      return { top, documentTop: top + scrollY };
    }, id);
    const targetId = card(target);
    const releaseAndCheck = async (gate, path) => {
      const before = await position(targetId);
      gate.resolve();
      await page.waitForFunction(id =>
        document.getElementById(id)?.textContent.includes('background29'),
      { timeout: 10000 }, card(path));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const after = await position(targetId);
      assert.ok(after.documentTop - before.documentTop > 300, 'the patch above displaced the selected file in the document');
      assert.ok(Math.abs(after.top - before.top) < 2, `selected file moved by ${after.top - before.top}px in the viewport`);
      assert.equal(await page.$eval(targetRow, button => button.getAttribute('aria-current')), 'true');
    };
    await releaseAndCheck(headGate, first);

    const beforeReading = await page.evaluate(() => scrollY);
    await page.mouse.move(1050, 500);
    await page.mouse.wheel({ deltaY: 250 });
    await page.waitForFunction(previous => scrollY > previous + 200, { timeout: 5000 }, beforeReading);
    await releaseAndCheck(otherGate, second);

    const previousScrollY = await page.evaluate(() => scrollY);
    await page.mouse.wheel({ deltaY: -900 });
    await page.waitForFunction((previous, selector) => scrollY < previous - 300 &&
      document.querySelector(selector)?.getAttribute('aria-current') !== 'true',
    { timeout: 5000 }, previousScrollY, targetRow);
    console.log('Late patches preserve the tree jump position without blocking manual scrolling');
  } finally {
    baseGate.resolve();
    headGate.resolve();
    otherGate.resolve();
  }
};
