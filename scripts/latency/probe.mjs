import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import { mockProxy } from '../browser/mock-proxy.mjs';
import { measureDiffScroll } from '../browser/review/scroll-perf.mjs';
import { measureHomePalette, measureReviewFields } from './fields.mjs';
import { card, configureReview, route } from './fixture.mjs';

const chat = '[data-ai-mr-chat] textarea';

// Install before the renderer loads, so first code and first color share a time origin.
function observe() {
  const samples = { keys: [], events: [], frames: [], syntax: [] };
  window.reviewTimings = samples;
  if (!PerformanceObserver.supportedEntryTypes.includes('event')) {
    throw new Error('Chromium Event Timing required');
  }
  new PerformanceObserver((list) => {
    for (const event of list.getEntries()) {
      if (event.name === 'keydown')
        samples.events.push([event.startTime, event.duration]);
    }
  }).observe({ type: 'event', durationThreshold: 16 });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key.length !== 1) return;
      const t = event.timeStamp;
      samples.keys.push(t);
      // A frame callback measures main-thread availability, before paint.
      requestAnimationFrame(() =>
        samples.frames.push([t, performance.now() - t]),
      );
    },
    true,
  );
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (data, ...rest) {
    if (data?.type === 'syntax') samples.syntax.push(data.emit);
    return send.call(this, data, ...rest);
  };
  function checkFrame() {
    if (document.querySelector('.git-diff-code code'))
      samples.code ??= performance.now();
    if (document.querySelector('.git-diff-code code .git-diff-token')) {
      samples.color = performance.now();
    } else requestAnimationFrame(checkFrame);
  }
  if (location.pathname.startsWith('/repository/'))
    requestAnimationFrame(checkFrame);
}

function keyCode(key) {
  if (key === ' ') return 'Space';
  if (key === '-') return 'Minus';
  return /\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`;
}

async function typeText(page, session, selector, text, settle) {
  await page.waitForSelector(selector, { visible: true });
  await page.$eval(selector, (input) => {
    input.scrollIntoView({ block: 'center', behavior: 'instant' });
    input.focus({ preventScroll: true });
    input.select();
  });
  await pause(settle);
  const start = await page.evaluate(() => performance.now());
  const pending = [];
  const origin = Date.now();
  // Don't let the previous key's acknowledgement slow down the typist.
  for (const [i, key] of Array.from(text).entries()) {
    await pause(Math.max(0, origin + i * 60 - Date.now()));
    const event = {
      key,
      code: keyCode(key),
      windowsVirtualKeyCode:
        key === '-' ? 189 : key.toUpperCase().charCodeAt(0),
      timestamp: Date.now() / 1000,
    };
    pending.push(
      session.send('Input.dispatchKeyEvent', {
        ...event,
        type: 'keyDown',
        text: key,
      }),
      session.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' }),
    );
  }
  await Promise.all(pending);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await pause(280);
  const result = await page.$eval(
    selector,
    (input, start) => {
      const { keys, events, frames } = window.reviewTimings;
      return {
        value: input.value,
        keys: keys.filter((t) => t >= start - 1).length,
        frameMs: frames
          .filter(([t]) => t >= start - 1)
          .map(([, ms]) => Math.round(ms * 10) / 10),
        durations: events.filter(([t]) => t >= start - 1).map(([, ms]) => ms),
      };
    },
    start,
  );
  assert.equal(result.value, text);
  assert.equal(result.keys, text.length);
  assert.ok(result.durations.length <= result.keys);
  assert.equal(result.frameMs.length, result.keys);
  return result;
}

// A static textarea in the same window controls for compositor latency.
export async function measureControl(page, url) {
  const control = `${url}/control.html`;
  await mockProxy(page, control, (req) =>
    req.respond({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><textarea cols="60" rows="6"></textarea>',
    }),
  );
  await page.goto(control, { waitUntil: 'domcontentloaded' });
  const session = await page.createCDPSession();
  return typeText(page, session, 'textarea', 'check this change again', 600);
}

async function typeChat(page, session, text) {
  await page.click('.mr-overview-segments button::-p-text(Chat)');
  return typeText(page, session, chat, text, 1200);
}

// This function runs in the renderer. Verify that both versions reached the same line.
async function jump(selector, percent) {
  const el = document.querySelector(selector);
  const { syntax } = window.reviewTimings;
  const count = syntax.length;
  const start = performance.now();
  window.scrollBy({
    top:
      el.getBoundingClientRect().top +
      (el.offsetHeight * percent) / 100 -
      innerHeight / 2,
    behavior: 'instant',
  });
  let codeMs;
  while (performance.now() - start < 12000) {
    await new Promise(requestAnimationFrame);
    const { left, width } = el.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, innerHeight / 2);
    const line = hit?.closest('.git-diff-code')?.querySelector('code');
    if (!line?.dataset.navLine || !el.contains(line)) continue;
    codeMs ??= performance.now() - start;
    if (!line.querySelector('.git-diff-token')) continue;
    return {
      target: [line.dataset.navSide, line.dataset.navLine, line.textContent],
      codeMs: Math.round(codeMs),
      colorMs: Math.round(performance.now() - start),
      hiddenChunks: syntax.slice(count).filter((emit) => !emit).length,
    };
  }
  throw Error(`No highlighted line at ${percent}%`);
}

export async function measure(page, url, { fieldsOnly, stress } = {}) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const session = await page.createCDPSession();
  await configureReview(page);
  await page.evaluateOnNewDocument(observe);
  const type = (selector, text) => typeText(page, session, selector, text, 300);
  let home;
  if (fieldsOnly) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    home = await measureHomePalette(page, type);
  }
  await page.goto(url + route, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(`${card} .git-diff-code code`);
  await page.waitForFunction(() => window.reviewTimings.color);
  const initial = await page.evaluate(() => {
    const { code, color } = window.reviewTimings;
    return {
      view: [innerWidth, innerHeight, devicePixelRatio],
      files: document.querySelectorAll('.git-diff > article').length,
      codeMs: Math.round(code),
      firstColorLagMs: Math.round(color - code),
    };
  });
  assert.deepEqual(initial.view, [1460, 930, 1]);
  assert.equal(initial.files, 255);
  await pause(350);
  if (fieldsOnly) {
    const fields = { home, ...(await measureReviewFields(page, type)) };
    assert.deepEqual(errors, []);
    return { initial, fields };
  }
  if (stress) {
    // Start with a fresh viewport, before chat and jumps warm the token cache.
    const id = await page.$eval(card, (el) => el.id);
    const scroll = await measureDiffScroll(page, [id], { step: 960, jump: false });
    assert.deepEqual(errors, []);
    return { initial, scroll, stress };
  }
  const first = await typeChat(page, session, 'please review this code');
  await page.click('.mr-overview-segments button::-p-text(Description)');
  await pause(500);
  const jumps = {};
  for (const pct of [80, 20, 90, 60, 82, 86]) {
    jumps[pct] = await page.evaluate(jump, card, pct);
    await pause(200);
  }
  const id = await page.$eval(card, (el) => el.id);
  const scroll = await measureDiffScroll(page, [id], { jump: false });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await pause(600);
  const last = await typeChat(page, session, 'check this change again');
  assert.deepEqual(errors, []);
  return { initial, first, jumps, scroll, last };
}
