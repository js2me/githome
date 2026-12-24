import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import electron from 'electron';
import { report } from './report.mjs';
import { serve } from './server.mjs';

const out = `release/wails/bench-${Date.now()}`;
mkdirSync(out, { recursive: true });
console.log(out);
async function run(shell, scenario, round) {
  const profile = mkdtempSync(`${out}/profile-`);
  const env = { ...process.env, HOME: `${process.cwd()}/${profile}` };
  // Both windows and the screenshot must use the same Xvfb display, even on GNOME.
  delete env.WAYLAND_DISPLAY;
  delete env.WAYLAND_SOCKET;
  env.GDK_BACKEND = 'x11';
  for (const key of ['CONFIG', 'CACHE', 'DATA'])
    env[`XDG_${key}_HOME`] = `${env.HOME}/${key}`;
  const samples = [];
  let ready, idleStart, done;
  const result = new Promise((resolve) => (done = resolve));
  const server = await serve(scenario, (data) => {
    if (data.ready) {
      ready = performance.now() - start;
      idleStart = Date.now() / 1000 + 5;
    } else done(data);
  });
  env.GITHOME_DEMO_PORT = String(server.address().port);
  const start = performance.now();
  const child =
    shell === 'wails'
      ? spawn('release/wails/githome', [], { env })
      : spawn(
          electron,
          [
            'scripts/desktop/electron.cjs',
            '--force-device-scale-factor=1',
            '--ozone-platform=x11',
            ...(process.env.BENCH_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
          ],
          { env },
        );
  const exited = once(child, 'exit');
  exited.then((status) => done({ failure: `exit ${status}` }));
  child.stderr.pipe(process.stderr, { end: false });
  child.stdout.pipe(process.stdout, { end: false });
  const monitor = spawn('python3', [
    'scripts/desktop/sample.py',
    String(child.pid),
  ]);
  monitor.once('error', (error) => done({ failure: error.message }));
  monitor.once('exit', (code) => {
    if (code) done({ failure: 'Process tree sampling failed. See stderr.' });
  });
  monitor.stderr.pipe(process.stderr, { end: false });
  createInterface({ input: monitor.stdout }).on('line', (line) =>
    samples.push(JSON.parse(line)),
  );
  const timeout = setTimeout(() => done({ failure: 'timeout' }), 60000);
  try {
    const data = await result;
    if (data.metrics?.jumpMs === null)
      console.warn(shell, 'file-4999.ts was outside the viewport after 5 s');
    if (round === 0 || data.failure)
      execFileSync('python3', [
        '-c',
        'import sys; from PIL import ImageGrab; ImageGrab.grab().save(sys.argv[1])',
        `${out}/${shell}-${scenario}.png`,
      ]);
    if (
      data.failure ||
      data.errors?.length ||
      !Number.isFinite(ready) ||
      monitor.exitCode !== null ||
      !samples.length ||
      data.metrics?.width !== 1280 ||
      data.metrics?.height !== 800
    )
      throw Error(JSON.stringify(data));
    const metrics = {
      ...data.metrics,
      launchMs: ready,
      peakMiB: Math.max(...samples.map((s) => s[1])),
    };
    if (scenario === '255') {
      const idle = samples.filter((s) => s[0] >= idleStart);
      if (idle.length < 2) throw Error('Missing idle samples');
      metrics.idleMiB = idle.reduce((sum, s) => sum + s[1], 0) / idle.length;
      metrics.cpu =
        (100 * (idle.at(-1)[2] - idle[0][2])) / (idle.at(-1)[0] - idle[0][0]);
    }
    const line = JSON.stringify({ shell, scenario, round, metrics });
    console.log(line);
    appendFileSync(`${out}/runs.jsonl`, `${line}\n`);
  } finally {
    clearTimeout(timeout);
    monitor.kill();
    child.kill('SIGTERM');
    await exited;
    server.close();
    server.closeAllConnections();
    rmSync(profile, { recursive: true, force: true });
  }
}
for (let round = 0; round <= Number(process.env.RUNS ?? 20); round++) {
  for (const scenario of (process.env.CASES ?? '255,1000,5000,lines').split(
    ',',
  )) {
    for (const shell of (
      process.env.SHELLS ?? (round % 2 ? 'electron,wails' : 'wails,electron')
    ).split(',')) {
      await run(shell, scenario, round);
    }
  }
}
report(out);
