import assert from 'node:assert/strict';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import electron from 'electron';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';
import { readGraphics, startWeston } from './graphics/wayland.mjs';
import { measure, measureControl } from './probe.mjs';
import { summarize } from './report.mjs';

const gpu = process.env.BENCH_GPU === '1';
const fieldsOnly = process.env.FIELDS === '1';
const stress = process.env.SCROLL_STRESS === '1';
assert.ok(!(fieldsOnly && stress), 'Choose either FIELDS or SCROLL_STRESS');
const runs = Number(process.env.RUNS ?? 20);
assert.ok(
  Number.isSafeInteger(runs) && runs > 0,
  'RUNS must be a positive integer',
);
const base = 'release/latency';
const bundles = {
  before: resolve(process.env.BEFORE ?? `${base}/v125`),
  after: resolve(process.env.AFTER ?? `${base}/timing`),
};
for (const dir of Object.values(bundles)) {
  assert.ok(
    existsSync(join(dir, 'index.html')),
    `Missing renderer at ${dir}. See docs/review-latency.md`,
  );
}
const out = resolve(base, `bench-${Date.now()}`);
mkdirSync(out, { recursive: true });
console.log(out);

async function launch(origin) {
  const profile = mkdtempSync(join(out, 'profile-'));
  const env = {
    ...process.env,
    HOME: profile,
    XDG_CONFIG_HOME: join(profile, 'config'),
    XDG_CACHE_HOME: join(profile, 'cache'),
    XDG_DATA_HOME: join(profile, 'data'),
  };
  let browser, stopDisplay;
  try {
    if (gpu) stopDisplay = await startWeston(env);
    browser = await puppeteer.launch({
      executablePath: electron,
      headless: false,
      dumpio: process.env.BENCH_DEBUG === '1',
      defaultViewport: null,
      ignoreDefaultArgs: true,
      env,
      args: [
        `--user-data-dir=${profile}`,
        gpu ? '--ozone-platform=wayland' : '--ozone-platform=x11',
        '--force-device-scale-factor=1',
        ...(process.env.BENCH_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
        join(import.meta.dirname, 'window.cjs'),
      ],
    });
    const target = await browser.waitForTarget(
      (t) => t.type() === 'page' && t.url() === 'about:blank#ready',
    );
    const page = await target.page();
    const data = await measure(page, origin, { fieldsOnly, stress });
    if (!stress) data.control = await measureControl(page, origin);
    if (gpu) data.graphics = await readGraphics(browser);
    return data;
  } finally {
    try {
      await browser?.close();
    } finally {
      await stopDisplay?.();
      rmSync(profile, { recursive: true, force: true });
    }
  }
}

const servers = [];
const urls = {};
const samples = { before: [], after: [] };
let targets, graphics;
try {
  for (const [variant, outDir] of Object.entries(bundles)) {
    const server = await preview({
      configFile: false,
      envFile: false,
      publicDir: false,
      build: { outDir },
      preview: { host: '127.0.0.1', port: 0 },
    });
    servers.push(server);
    urls[variant] = `http://127.0.0.1:${server.httpServer.address().port}`;
  }
  for (let round = 0; round <= runs; round++) {
    for (const variant of round % 2
      ? ['before', 'after']
      : ['after', 'before']) {
      console.log(round || 'warmup', variant);
      const data = await launch(urls[variant]);
      if (gpu) {
        graphics ??= data.graphics;
        assert.deepEqual(data.graphics, graphics, 'Graphics backend changed');
      }
      if (data.jumps) {
        const lines = Object.values(data.jumps).map((jump) => jump.target);
        targets ??= lines;
        assert.deepEqual(lines, targets, 'Different diff lines reached');
      }
      appendFileSync(
        join(out, 'runs.jsonl'),
        `${JSON.stringify({ round, variant, ...data })}\n`,
      );
      if (round) samples[variant].push(data);
    }
  }
  const report = {
    graphics,
    before: summarize(samples.before),
    after: summarize(samples.after),
  };
  writeFileSync(
    join(out, 'summary.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await Promise.all(servers.map((server) => server.close()));
}
