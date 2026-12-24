import { spawn } from 'node:child_process';
import { once } from 'node:events';

process.env.GITHOME_DEMO_PORT ??= '0';
const { server } = await import('../../scripts/demo/navigation/server.mjs');

try {
  const child = spawn('release/wails/githome-dev', [], {
    env: {
      ...process.env,
      GITHOME_DEMO_PORT: String(server.httpServer.address().port),
    },
    stdio: 'inherit',
  });
  const [code] = await once(child, 'exit');
  process.exitCode = code ?? 1;
} finally {
  await server.close();
}
