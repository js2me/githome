import assert from 'node:assert/strict';

const FALLBACK_DIFF_PATH = 'packages/feature-00000/file-0.ts';

const source = (side) => Array.from({ length: 3000 }, (_, index) =>
  // Keep a shared line so this exercises diff computation, not the linear
  // shortcut for totally disjoint snapshots.
  index === 1500 ? '// common context' : `export const ${side}Line${index} = "${side}";`).join('\n');

export const measureFallbackDiff = async ({ page, goto, data, setFixture, card, row }) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const refs = new Set();
  const before = source('before');
  const after = source('after');
  data.files[0] = { ...data.files[0], diff: '', collapsed: true, added_lines: 3000, removed_lines: 3000 };
  setFixture({
    ...data,
    rawFile: async (path, ref) => {
      if (path !== FALLBACK_DIFF_PATH) return;
      refs.add(ref);
      await gate;
      return ref === 'base-sha' ? before : after;
    },
  });

  let usedWorker = false;
  const watchWorker = (worker) => {
    if (worker.url().includes('modified-patch.worker')) usedWorker = true;
  };
  page.on('workercreated', watchWorker);
  try {
    await goto();
    const target = data.files[1].new_path;
    const targetRow = `${row}[title="${target}"]`;
    await page.waitForSelector(targetRow);
    const limit = Date.now() + 5000;
    while (refs.size < 2 && Date.now() < limit)
      await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(refs, new Set(['base-sha', 'head-sha']), 'loads both refs for the missing patch');

    await page.evaluate((targetRow) => {
      const start = performance.now();
      const stats = window.__fallbackPerf = { maxGap: 0, lastTick: start };
      stats.timer = setInterval(() => {
        const now = performance.now();
        stats.maxGap = Math.max(stats.maxGap, now - stats.lastTick);
        stats.lastTick = now;
      }, 16);
      const jumpAt = performance.now() + 120;
      setTimeout(() => {
        stats.inputDelay = performance.now() - jumpAt;
        document.querySelector(targetRow).click();
      }, 120);
    }, targetRow);
    release();

    const fallbackId = card(FALLBACK_DIFF_PATH);
    await page.waitForFunction((targetId) => {
      const code = document.getElementById(targetId)?.querySelector('.git-diff-code code');
      if (!Number.isFinite(window.__fallbackPerf.inputDelay) || !code) return false;
      const { top, bottom } = code.getBoundingClientRect();
      return top < innerHeight && bottom > 0;
    }, {}, card(target));
    // The jump leaves the reconstructed file offscreen. Reveal it and check the
    // actual patch, so a loading banner or a failed worker cannot pass.
    await page.$eval(`${row}[title="${FALLBACK_DIFF_PATH}"]`, (button) => button.click());
    await page.waitForFunction((id) => [...document.getElementById(id).querySelectorAll('code')]
      .some((line) => line.textContent.includes('beforeLine0')), {}, fallbackId);
    const metrics = await page.evaluate(() => {
      const { maxGap, inputDelay, timer } = window.__fallbackPerf;
      clearInterval(timer);
      return { maxGap, inputDelay };
    });
    return { ...metrics, usedWorker };
  } finally {
    page.off('workercreated', watchWorker);
    release();
  }
};
