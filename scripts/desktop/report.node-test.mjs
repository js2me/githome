import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../latency/report.mjs';
import { summarizeRuns } from './report.mjs';
import { statistics } from './statistics.mjs';

test('computes median and nearest-rank p95 after warmup', () => {
  const rows = Array.from({ length: 21 }, (_, round) => ({
    shell: 'electron',
    scenario: '255',
    round,
    metrics: { openMs: round || 9999 },
  }));
  assert.deepEqual(summarizeRuns(rows)['electron-255'], {
    runs: 20,
    openMs: { p50: 10.5, p95: 19 },
  });
  assert.throws(() => statistics([null, 1]));
});

test('mounting the last file does not count as a visible jump', () => {
  const row = (round, jumpMs) => ({
    shell: 'wails',
    scenario: '5000',
    round,
    metrics: { mountedMs: 400, jumpMs },
  });
  const miss = row(1, null);
  const result = summarizeRuns([miss, row(2, 900)])['wails-5000'];
  assert.equal(result.visibleJumps, 1);
  assert.equal(result.runs, 2);
  assert.equal(result.jumpMs.p50, 900);
  assert.equal(summarizeRuns([miss])['wails-5000'].jumpMs, null);
  const legacy = { ...miss, metrics: { jumpMs: 400 } };
  assert.deepEqual(summarizeRuns([legacy])['wails-5000'], {
    runs: 1,
    mountedMs: { p50: 400, p95: 400 },
  });
});

test('keeps keys below the Event Timing threshold in the sample', () => {
  const { chatBefore, chatAfter } = summarize([
    {
      first: { keys: 20, durations: [16, 72] },
      last: { keys: 20, durations: [] },
      jumps: {},
      initial: { codeMs: 1, firstColorLagMs: 2 },
      scroll: { frameMsP95: 17, scriptMs: 10, layoutMs: 5, blankFrames: 0 },
    },
  ]);
  assert.deepEqual(chatBefore, { keys: 20, over50: 1, p50: '<16', p95: 16 });
  assert.deepEqual(chatAfter, { keys: 20, over50: 0, p50: '<16', p95: '<16' });
});

test('sums slow and blank frames in scroll stress runs without chat or jumps', () => {
  const sample = (frameMsP95, framesOver25Ms, blankFrames) => ({
    stress: true,
    scroll: { frameMsP95, framesOver25Ms, blankFrames, scriptMs: 10, layoutMs: 5 },
  });
  const result = summarize([sample(17, 2, 0), sample(33, 10, 1)]);
  assert.equal(result.runs, 2);
  assert.equal(result.stress, true);
  assert.equal(result.blankFrames, 1);
  assert.equal(result.framesOver25Ms, 12);
  assert.deepEqual(result.frameMsP95, { p50: 25, p95: 33 });
});

test('pools keypresses by field and leaves a partially censored median unknown', () => {
  const sample = (durations) => ({
    fields: {
      chat: { keys: 2, durations },
      tree: { keys: 3, durations: [24, 32, 56] },
    },
  });
  const { runs, fields } = summarize([sample([]), sample([16, 24])]);
  assert.equal(runs, 2);
  assert.deepEqual(fields.chat, { keys: 4, over50: 0, p50: null, p95: 24 });
  assert.deepEqual(fields.tree, { keys: 6, over50: 2, p50: 32, p95: 56 });
});

test('keeps plain textarea, animation callbacks and presentation times separate', () => {
  const control = { keys: 2, durations: [88, 96], frameMs: [9, 15] };
  const chat = { keys: 2, durations: [120, 128], frameMs: [20, 22] };
  const result = summarize([{ control, fields: { chat } }]);
  assert.equal(result.control.p95, 96);
  assert.equal(result.fields.chat.p95, 128);
  assert.deepEqual(result.control.toFrameMs, { p50: 12, p95: 15 });
  assert.deepEqual(result.fields.chat.toFrameMs, { p50: 21, p95: 22 });
});
