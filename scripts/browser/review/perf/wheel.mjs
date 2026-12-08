import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const position = { x: 1500, y: 1050 };

const measureWheel = async (page, session, delta, count) => {
  await page.evaluate(({ x, y }) => {
    const samples = window.__diffWheelSamples = [];
    const measure = (time) => {
      if (window.__diffWheelSamples !== samples) return;
      const hit = document.elementFromPoint(x, y);
      const article = hit?.closest('.git-diff > article');
      const visible = [hit, ...[-24, 24].map(dy => document.elementFromPoint(x, y + dy))]
        .some(node => node?.closest('.git-diff-code'));
      const missing = !visible && (article?.hasAttribute('data-diff-placeholder') ||
        (article?.querySelector('.git-diff-virtual-rows') &&
          !hit.closest('.git-diff-file-header, .git-diff-hunk, .git-diff-discussion')));
      samples.push({ time, top: scrollY, missing: Boolean(missing) });
      requestAnimationFrame(measure);
    };
    requestAnimationFrame(measure);
  }, position);

  // Deliver wheel inputs on a fixed clock, even while Chromium is still
  // catching up. Waiting for a rendered frame masks the reported stalls.
  const start = performance.now() + 60;
  const inputs = [];
  for (let i = 0; i < count; i++) {
    await delay(Math.max(0, start + i * 28 - performance.now()));
    inputs.push(session.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel', ...position, deltaX: 0, deltaY: delta,
    }));
  }
  await Promise.all(inputs);
  await delay(500);

  return await page.evaluate(() => {
    const samples = window.__diffWheelSamples;
    delete window.__diffWheelSamples;
    const start = samples.findIndex(sample => sample.top !== samples[0].top);
    const end = samples.findLastIndex((sample, i) => i > 0 && sample.top !== samples[i - 1].top);
    let blankSince;
    let maxBlankMs = 0;
    let blankFrames = 0;
    const frames = [];
    if (start > 0) for (let i = start; i < samples.length; i++) {
      const sample = samples[i];
      if (i <= end) {
        frames.push(sample.time - samples[i - 1].time);
        if (sample.missing) {
          blankFrames++;
          blankSince ??= sample.time;
        }
      }
      if (blankSince !== undefined && (!sample.missing || i === samples.length - 1)) {
        maxBlankMs = Math.max(maxBlankMs, sample.time - blankSince);
        blankSince = undefined;
      }
      if (i >= end && blankSince === undefined) break;
    }
    frames.sort((a, b) => a - b);
    return {
      moved: samples.at(-1).top - samples[0].top,
      frames: frames.length,
      p95Ms: Math.round(frames[Math.ceil(frames.length * 0.95) - 1] ?? 0),
      blankFrames,
      maxBlankMs: Math.round(maxBlankMs),
    };
  });
};

export const measureReviewWheel = async (page, firstId) => {
  await page.evaluate(id => document.getElementById(id).scrollIntoView({ behavior: 'instant' }), firstId);
  await page.waitForFunction(id =>
    document.getElementById(id)?.querySelector('.git-diff-code code'), { timeout: 15000 }, firstId);
  // Wait for the first viewport to be decorated before testing normal scrolling.
  await page.waitForFunction(id =>
    document.getElementById(id)?.querySelector('.git-diff-token'), { timeout: 15000 }, firstId);
  const session = await page.createCDPSession();
  try {
    const within = await measureWheel(page, session, 550, 44);
    const across = await measureWheel(page, session, 9000, 26);
    assert.ok(within.moved >= 20_000 && across.moved >= 200_000, 'wheel traverses both scenarios');
    return { within, across };
  } finally {
    await session.detach();
  }
};
