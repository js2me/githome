import assert from 'node:assert/strict';
import { checkFallbackPriority } from './review/perf/fallback-priority.mjs';
import { measureReviewWheel } from './review/perf/wheel.mjs';
import { measureFallbackDiff } from './review/fallback-perf.mjs';
import { measureDiffScroll } from './review/scroll-perf.mjs';

const row = '.changes-file-tree__nav [data-changes-file-id]';
const card = (path) => `diff-file-${encodeURIComponent(`${path}\0${path}`)}`;
const patch = (pairs) =>
  [
    `@@ -1,${pairs} +1,${pairs} @@`,
    ...Array.from({ length: pairs }, (_, i) => `-export const line${i} = "before one two";`),
    ...Array.from({ length: pairs }, (_, i) => `+export const line${i} = "after two one";`),
  ].join('\n');

const fixture = (count, discussionCount = 0, longFiles = 0, pairs = 1) => {
  const shortPatch = patch(1);
  const longPatch = longFiles ? patch(pairs) : shortPatch;
  const files = Array.from({ length: count }, (_, i) => {
    const path = `packages/feature-${String(i).padStart(5, '0')}/file-${i}.ts`;
    return { old_path: path, new_path: path, diff: i < longFiles ? longPatch : shortPatch };
  });
  const discussions = files.slice(0, discussionCount).map(({ old_path, new_path }, index) => ({
    id: `perf-${index}`,
    individual_note: false,
    notes: [{
      id: index + 1, body: 'Review comment', created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z', author: { id: 1, name: 'Reviewer' },
      position: { position_type: 'text', old_path, new_path, new_line: 1 },
    }],
  }));
  return { files, discussions };
};

const summary = (samples) => {
  const result = {};
  for (const key of Object.keys(samples[0])) {
    const values = samples.map((item) => item[key]).filter(Number.isFinite).sort((a, b) => a - b);
    const quantile = (p) => values.length ? Math.round(values[Math.ceil(values.length * p) - 1] * 10) / 10 : null;
    result[key] = { p50: quantile(0.5), p95: quantile(0.95) };
  }
  return result;
};

export const runReviewPerf = async ({ page, base, setFixture }) => {
  const runs = Number(process.env.GITHOME_REVIEW_PERF_RUNS ?? 20);
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument((rowSelector) => {
    const metrics = window.__reviewPerf = { longTasks: [] };
    new PerformanceObserver((list) => {
      metrics.longTasks.push(...list.getEntries().map(({ startTime, duration }) => [startTime, duration]));
    }).observe({ type: 'longtask', buffered: true });
    const parse = Response.prototype.json;
    Response.prototype.json = async function (...args) {
      const data = await parse.apply(this, args);
      if (this.url.includes('/155/diffs_batch.json')) metrics.data = performance.now();
      return data;
    };
    document.addEventListener('click', (event) => {
      const element = event.target.closest(rowSelector);
      if (element) {
        metrics.target = `diff-file-${element.dataset.changesFileId}`;
        metrics.jump = performance.now();
      }
    }, true);
    const measureFrame = () => {
      const { data, target } = metrics;
      if (data && !metrics.tree && document.querySelector(rowSelector)) metrics.tree = performance.now();
      const active = target && document.getElementById(target);
      if (active && !metrics.code) {
        const line = [...active.querySelectorAll('.git-diff-code code')].find((candidate) => {
          const { top, bottom } = candidate.getBoundingClientRect();
          return bottom > 0 && top < innerHeight;
        });
        if (line) metrics.code = performance.now();
      }
      if (metrics.code && !metrics.color && active?.querySelector('.git-diff-token')) metrics.color = performance.now();
      if (!metrics.color) requestAnimationFrame(measureFrame);
    };
    requestAnimationFrame(measureFrame);
  }, row);

  const goto = () => page.goto(`${base}/repository/1/merge-requests/155`, { waitUntil: 'domcontentloaded' });
  const findFile = async (path) => {
    const input = '.changes-file-tree__search-input';
    await page.locator(input).fill(path.split('/').at(-1));
    const selector = `${row}[title="${path}"]`;
    await page.waitForSelector(selector, { timeout: 10000 });
    await page.$eval(selector, (button) => button.click());
  };

  const fallbackOnly = process.env.GITHOME_REVIEW_PERF_FALLBACK_ONLY === '1';
  const wheelOnly = process.env.GITHOME_REVIEW_PERF_WHEEL_ONLY === '1';
  const scrollOnly = wheelOnly || process.env.GITHOME_REVIEW_PERF_SCROLL_ONLY === '1';
  const cases = [
    ['255 files', fixture(255), false],
    ['1000 files + 500 discussions', fixture(1000, 500), false],
    ['5000 files', fixture(5000), false],
    ['10000 changed lines in clicked file', fixture(2, 0, 2, 5000), true],
  ];
  for (const [name, data, measureJump] of (scrollOnly || fallbackOnly ? [] : cases)) {
    console.log(`Measuring ${name} (${runs} runs)`);
    setFixture(data);
    const samples = [];
    for (let run = 0; run <= runs; run++) {
      await goto();
      await page.waitForFunction(() => !!window.__reviewPerf?.tree, { timeout: 20000 });
      if (measureJump) {
        await findFile(data.files.at(-1).new_path);
        await page.waitForFunction(() => !!window.__reviewPerf.code, { timeout: 15000 });
        await page.waitForFunction(() => !!window.__reviewPerf.color, { timeout: 10000 }).catch(() => undefined);
      } else {
        await page.waitForFunction((expected) => document.querySelectorAll('.git-diff > article').length === expected, { timeout: 20000 }, data.files.length);
      }
      await new Promise((resolve) => setTimeout(resolve, 120));
      const sample = await page.evaluate(() => {
        const m = window.__reviewPerf;
        return {
          treeMs: m.tree - m.data,
          jumpMs: m.code - m.jump,
          colorMs: m.color - m.code,
          longestTaskMs: Math.max(0, ...m.longTasks.filter(([start, duration]) => start + duration >= m.data).map(([, duration]) => duration)),
          treeRows: document.querySelectorAll('.changes-file-tree__row').length,
          fullCards: document.querySelectorAll('.git-diff > article > header').length,
        };
      });
      if (run) samples.push(sample);
    }
    console.log(JSON.stringify({ name, ...summary(samples) }));
  }

  await page.setViewport({ width: 2546, height: 1440 });
  const cpuRate = Number(process.env.GITHOME_REVIEW_PERF_CPU ?? 4);
  await page.emulateCPUThrottling(cpuRate);
  if (!scrollOnly) {
    const fallback = await measureFallbackDiff({ page, goto, data: fixture(431), setFixture, card, row });
    console.log(JSON.stringify({ name: '431 files with a missing patch', ...fallback }));
    assert.ok(fallback.usedWorker, 'reconstructs the patch outside the renderer');
    assert.ok(fallback.inputDelay < 350, `File jump waited ${fallback.inputDelay}ms for the renderer`);
    await checkFallbackPriority({ page, goto, data: fixture(3), setFixture, card, row });
  }
  if (fallbackOnly) return;

  const scroll = fixture(431);
  const longPatch = patch(2000);
  const longFiles = Array.from({ length: 20 }, (_, index) => {
    const file = scroll.files[index * 22];
    file.diff = longPatch;
    return card(file.new_path);
  });
  setFixture(scroll);
  const wheelRuns = Number(process.env.GITHOME_REVIEW_PERF_WHEEL_RUNS ?? 1);
  if (wheelRuns > 0) {
    await page.setViewport({ width: 3842, height: 2160 });
    for (let run = 0; run < wheelRuns; run++) {
      await goto();
      await page.waitForFunction((count) =>
        document.querySelectorAll('.git-diff > article').length === count, {}, scroll.files.length);
      const wheel = await measureReviewWheel(page, longFiles[0]);
      console.log(JSON.stringify({ name: 'continuous wheel scroll', ...wheel }));
      if (cpuRate <= 4 && process.env.GITHOME_REVIEW_PERF_REPORT_ONLY !== '1') {
        assert.ok(wheel.within.maxBlankMs <= 200,
          `Code was missing within a loaded file for ${wheel.within.maxBlankMs}ms`);
        assert.ok(wheel.across.maxBlankMs <= 750,
          `Code was missing across files for ${wheel.across.maxBlankMs}ms`);
      }
    }
    await page.setViewport({ width: 2546, height: 1440 });
  }
  if (wheelOnly) return;
  const scrollRuns = Number(process.env.GITHOME_REVIEW_PERF_SCROLL_RUNS ?? 3);
  const samples = [];
  for (let run = 0; run < scrollRuns; run++) {
    await goto();
    await page.waitForFunction((count) =>
      document.querySelectorAll('.git-diff > article').length === count, {}, scroll.files.length);
    if (run === 0) {
      const steady = await measureDiffScroll(page, longFiles, { step: 80, jump: false });
      console.log(JSON.stringify({ name: 'steady diff scroll', ...steady }));
      assert.ok(steady.rowUpdates > 0 && steady.rowUpdates <= 30,
        `The rendered row window changed ${steady.rowUpdates} times in 60 frames`);
      assert.ok(steady.blankFrames <= 2, `Steady scrolling showed ${steady.blankFrames} blank frames`);
    }
    const sample = await measureDiffScroll(page, longFiles);
    assert.equal(sample.jumpsShowingCode, longFiles.length - 1, 'every jump shows code in the target file');
    assert.ok(sample.maxJumpFrames <= 4, `Jump took ${sample.maxJumpFrames} frames to show code`);
    assert.ok(sample.blankFrames <= 2, `Fast scrolling showed ${sample.blankFrames} blank frames`);
    samples.push(sample);
  }
  console.log(JSON.stringify({
    name: 'fast diff scroll',
    ...summary(samples),
  }));
  await new Promise((resolve) => setTimeout(resolve, 800));
  console.log(JSON.stringify({
    name: 'scroll across 431 files including 20 long files',
    ...await page.evaluate(() => ({
      fullCards: document.querySelectorAll('.git-diff > article > header').length,
      mountedBodies: document.querySelectorAll('.git-diff .diff-viewport').length,
    })),
  }));
};
