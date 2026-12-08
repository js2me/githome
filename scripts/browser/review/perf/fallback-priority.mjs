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
  const otherGate = Promise.withResolvers();
  data.files = data.files.map(file => ({ ...file, diff: '', collapsed: true, added_lines: 1, removed_lines: 1 }));
  setFixture({
    ...data,
    rawFile: async (path, ref) => {
      if (path === first || path === second) {
        background.add(`${path}:${ref}`);
        await (path === first && ref === 'base-sha' ? baseGate.promise : otherGate.promise);
      } else if (path !== target) return;
      return ref === 'base-sha' ? 'export const priorityBefore = 1;\n'
        : 'export const priorityAfter = 2;\n';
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
  } finally {
    baseGate.resolve();
    otherGate.resolve();
  }
};
