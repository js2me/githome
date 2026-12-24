import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

// Each run gets its own display. Weston 14's headless kiosk can disconnect
// a second Chromium client when no input devices are attached.
export async function startWeston(env) {
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  delete env.WAYLAND_SOCKET;
  delete env.DBUS_SESSION_BUS_ADDRESS;
  env.XDG_RUNTIME_DIR = env.HOME;
  env.XDG_SESSION_TYPE = 'wayland';
  const socket = 'review';
  const child = spawn(
    process.env.WESTON || 'weston',
    [
      '--no-config',
      '--backend=headless',
      '--renderer=gl',
      '--shell=kiosk',
      `--socket=${socket}`,
      '--width=1460',
      '--height=930',
      '--refresh-rate=60000',
      '--idle-time=0',
    ],
    { env, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let log = '';
  child.stderr.on('data', (chunk) => {
    log += chunk;
  });
  await once(child, 'spawn');
  const exited = once(child, 'exit');
  const stop = async () => {
    child.kill();
    await exited;
  };
  const deadline = Date.now() + 5000;
  while (!existsSync(join(env.XDG_RUNTIME_DIR, socket))) {
    if (child.exitCode !== null || child.signalCode || Date.now() > deadline) {
      await stop();
      throw Error(`Weston did not start. ${log}`);
    }
    await pause(20);
  }
  env.WAYLAND_DISPLAY = socket;
  return stop;
}

export async function readGraphics(browser) {
  // Ask the Chromium browser process after the run so GPU startup is complete.
  const client = await browser.target().createCDPSession();
  const { gpu } = await client.send('SystemInfo.getInfo');
  const graphics = {
    renderer: gpu.auxAttributes?.glRenderer,
    compositing: gpu.featureStatus?.gpu_compositing,
    rasterization: gpu.featureStatus?.rasterization,
  };
  assert.match(graphics.compositing, /^enabled/);
  assert.match(graphics.rasterization, /^enabled/);
  assert.ok(graphics.renderer, 'Missing GL renderer');
  assert.doesNotMatch(
    graphics.renderer,
    /swiftshader|llvmpipe|softpipe|software/i,
  );
  return graphics;
}
